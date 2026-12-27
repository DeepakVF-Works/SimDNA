import json
import random
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from itertools import permutations

from backend import benchmark, engine, figures, kinetics
from backend.scheduler import MemoryPool, Scheduler
from backend.server import App, make_handler


def graph(n, pairs):
    return ([{"id": str(i), "label": str(i)} for i in range(n)],
            [{"from": str(a), "to": str(b)} for a, b in pairs])


SQUARE = [(0, 1), (1, 2), (2, 3), (3, 0)]


class EngineTests(unittest.TestCase):
    def test_four_edge_square(self):
        m = engine.generate(*graph(4, SQUARE))[3]
        self.assertEqual((m["generated"], m["valid"], m["invalid"], m["unique"]), (24, 8, 16, 4))
        self.assertAlmostEqual(m["strandValidityRate"], 8 / 24)
        self.assertAlmostEqual(m["filteringEfficiency"], 16 / 24)

    def test_square_with_diagonal(self):
        self.assertEqual(engine.generate(*graph(4, SQUARE + [(1, 3)]))[3]["valid"], 12)

    def test_random_graphs_match_networkx_brute_force_and_pruned_search(self):
        rng = random.Random(7)
        for _ in range(60):
            n = rng.randint(1, 7)
            pairs = [(a, b) for a in range(n) for b in range(a + 1, n) if rng.random() < .5]
            g, codes, strands, m = engine.generate(*graph(n, pairs))
            expected = {p for p in permutations(g.nodes) if all(g.has_edge(a, b) for a, b in zip(p, p[1:]))}
            self.assertEqual(m["valid"], len(expected))
            got = {tuple(s["nodes"]) for s in strands}
            self.assertEqual(got | {p[::-1] for p in got}, expected)
            self.assertEqual(m["unique"], len(strands))
            valid, kept = engine._pruned(n, engine.binding_matrix(g, codes))
            self.assertEqual((valid, len(kept)), (m["valid"], m["unique"]))

    def test_sequences_are_equal_length_and_distinct(self):
        codes = list(engine.encode_nodes(engine.build_graph(*graph(14, []))).values())
        self.assertEqual({len(c) for c in codes}, {20})
        self.assertEqual(len(set(codes)), 14)

    def test_duplex_energy_matches_hand_calculation(self):
        # CG + GA + AT + initiation (one G/C end, one A/T end)
        self.assertAlmostEqual(engine.duplex_energy("CGAT"), -2.17 - 1.30 - 0.88 + 0.98 + 1.03)

    def test_large_dense_graph_has_exact_count_and_capped_list(self):
        n = 12
        m = engine.generate(*graph(n, [(a, b) for a in range(n) for b in range(a)]))[3]
        self.assertEqual((m["valid"], m["returned"]), (479001600, engine.MAX_RETURNED_STRANDS))

    def test_gates(self):
        _, codes, strands, _ = engine.generate(*graph(4, SQUARE))
        run = lambda kind, sel: [s["path"] for s in engine.logic_filter(strands, codes, kind, sel)]
        self.assertEqual(run("and", ["0", "3"]), ["0-1-2-3"])
        self.assertEqual(run("or", ["0"]), ["0-1-2-3", "0-3-2-1"])
        self.assertEqual(run("not", ["0"]), ["1-0-3-2", "2-1-0-3"])
        self.assertEqual(run("and", ["0", "1", "2"]), [])

    def test_bad_graphs_are_rejected(self):
        nodes, _ = graph(2, [])
        for bad in [(nodes, [{"from": "0", "to": "9"}]), (nodes, [{"from": "0", "to": "0"}]),
                    (nodes + nodes, []), (None, []), graph(15, [])]:
            with self.assertRaises(engine.GraphError):
                engine.generate(*bad)


class KineticsTests(unittest.TestCase):
    def setUp(self):
        self.g = engine.build_graph(*graph(4, SQUARE))
        self.codes = engine.encode_nodes(self.g)

    def test_enthalpy_and_entropy_agree_with_the_37_degree_table(self):
        self.assertEqual(set(kinetics.STACKS), set(engine.NEAREST_NEIGHBOUR))
        for pair, (h, s) in kinetics.STACKS.items():
            self.assertAlmostEqual(h - 310.15 * s / 1000, engine.NEAREST_NEIGHBOUR[pair], delta=0.06)

    def test_yield_matches_the_exact_two_state_solution(self):
        import math
        t, dg = 37.0, -9.0  # weak joint, so both directions matter
        on = kinetics.K_ON * kinetics.CONCENTRATION
        off = kinetics.K_ON * math.exp(dg / (kinetics.R * 310.15))
        for duration in (0.5, 5.0):
            p = on / (on + off) * (1 - math.exp(-(on + off) * duration))
            r = kinetics.react(["a", "b", "c"], {("a", "b"): dg, ("b", "c"): dg}, t, 20000, duration)
            self.assertAlmostEqual(r["assembled"] / 20000, p * p, delta=0.015)

    def test_valid_joints_hold_and_heat_melts_them(self):
        path = ["0", "1", "2", "3"]
        cool = kinetics.react(path, kinetics.joint_energies(self.g, self.codes, 37), 37)
        hot = kinetics.react(path, kinetics.joint_energies(self.g, self.codes, 80), 80)
        self.assertGreater(cool["assembled"], 80)
        self.assertEqual(hot["assembled"], 0)

    def test_missing_edge_does_not_assemble(self):
        r = kinetics.react(["1", "3"], kinetics.joint_energies(self.g, self.codes))
        self.assertLess(r["assembled"], 5)

    def test_graph_without_edges(self):
        g = engine.build_graph(*graph(2, []))
        r = kinetics.react(["0", "1"], kinetics.joint_energies(g, engine.encode_nodes(g)))
        self.assertEqual((r["assembled"], r["meanTime"]), (0, None))


class BenchmarkTests(unittest.TestCase):
    def test_score(self):
        r = benchmark.score([1, 1, 0, 0], [1, 0, 1, 0])
        self.assertEqual((r["precision"], r["recall"], r["f1"]), (.5, .5, .5))
        self.assertIsNone(benchmark.score([0], [1])["precision"])

    def test_ideal_filter_is_exact(self):
        r = benchmark.accuracy(sizes=(4,), graphs=2, temperatures=(), copies=1)["rows"][0]
        self.assertEqual((r["fp"], r["fn"]), (0, 0))


class SchedulerTests(unittest.TestCase):
    def setUp(self):
        self.now = 0.0
        self.strands = engine.generate(*graph(4, SQUARE))[2]
        self.s = Scheduler(clock=lambda: self.now)
        self.s.load(self.strands)

    def test_runs_once_and_stops(self):
        self.s.start()
        self.now = 100
        st = self.s.state()
        self.assertFalse(st["isRunning"])
        self.assertEqual((len(st["completed"]), st["queue"], st["memory"]["used"]), (4, [], 0))
        self.now = 200
        self.assertEqual(self.s.state()["logs"], st["logs"])

    def test_pause_keeps_progress(self):
        self.s.start()
        self.now = 3
        self.s.pause()
        self.now = 50
        st = self.s.state()
        self.assertEqual((len(st["completed"]), st["current"], len(st["queue"])), (1, "strand-1", 2))
        self.s.start()
        self.now = 50.9
        self.assertEqual(len(self.s.state()["completed"]), 1)
        self.now = 51.1
        self.assertEqual(len(self.s.state()["completed"]), 2)

    def test_priority_orders_by_stability(self):
        self.s.set_algorithm("priority")
        energy = {s["id"]: s["energy"] for s in self.strands}
        order = [energy[i] for i in self.s.state()["queue"]]
        self.assertEqual(order, sorted(order))
        self.s.set_algorithm("fcfs")
        self.assertEqual(self.s.state()["queue"], [s["id"] for s in self.strands])

    def test_memory_reuses_freed_space(self):
        pool = MemoryPool(30)
        for k in "abc":
            pool.allocate(k, 10)
        with self.assertRaises(MemoryError):
            pool.allocate("d", 1)
        pool.free("b")
        self.assertEqual(pool.allocate("d", 10), 10)


class ApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(App(":memory:")))
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.base = f"http://127.0.0.1:{cls.server.server_port}/api"

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def call(self, path, body=None, ctype="application/json"):
        data = None if body is None else json.dumps(body).encode()
        req = urllib.request.Request(self.base + path, data, {"Content-Type": ctype})
        try:
            with urllib.request.urlopen(req) as r:
                raw, status = r.read(), r.status
                if r.headers.get_content_type().startswith("image/"):
                    return status, raw
        except urllib.error.HTTPError as e:
            with e:
                raw, status = e.read(), e.code
        return status, (raw.decode() if path.endswith(".dot") else json.loads(raw))

    def test_full_flow(self):
        nodes, edges = graph(4, SQUARE)
        p = "/sessions/test-flow-1"
        status, out = self.call(p + "/simulate", {"nodes": nodes, "edges": edges, "seq": 1})
        self.assertEqual((status, len(out["strands"])), (200, 4))
        self.assertEqual(self.call(p + "/simulate", {"nodes": nodes, "edges": edges, "seq": 1})[0], 409)
        self.assertEqual(self.call(p + "/filter", {"type": "not", "selected": ["0"]})[1]["strandIds"],
                         ["strand-2", "strand-3"])
        self.assertEqual(len(self.call(p + "/filter", {"type": "none", "selected": []})[1]["strandIds"]), 4)
        self.assertTrue(self.call(p + "/scheduler/start", {})[1]["isRunning"])
        self.assertFalse(self.call(p + "/scheduler/pause", {})[1]["isRunning"])
        self.assertIn('"0" -- "1"', self.call(p + "/graph.dot")[1])
        self.assertEqual(self.call("/runs")[1]["runs"][0]["valid"], 8)
        run = f"/runs/{out['runId']}/graph."
        self.assertEqual(self.call(run + "png")[1][:4], b"\x89PNG")
        self.assertIn('"0" -- "1"', self.call(run + "dot")[1])
        self.assertEqual(self.call(run + "svg")[0], 200 if figures.shutil.which("dot") else 501)
        self.assertEqual(self.call("/runs/999999/graph.png")[0], 404)

    def test_errors(self):
        p = "/sessions/test-errors"
        self.assertEqual(self.call(p + "/simulate", {"nodes": 1, "edges": []})[0], 400)
        self.assertEqual(self.call(p + "/simulate", [])[0], 400)
        self.assertEqual(self.call(p + "/simulate", {}, "text/plain")[0], 415)
        self.assertEqual(self.call(p + "/scheduler/algorithm", {"algorithm": "x"})[0], 400)
        self.assertEqual(self.call("/nope")[0], 404)


if __name__ == "__main__":
    unittest.main()

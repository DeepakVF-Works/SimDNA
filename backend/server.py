"""SimDNA HTTP API. Run from the project folder:  python3 -m backend.server"""
import argparse
import json
import mimetypes
import re
import threading
from collections import OrderedDict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

from . import engine, figures, kinetics
from .scheduler import Scheduler
from .store import RunStore

ROOT = Path(__file__).resolve().parent
DIST = ROOT.parent / "dist"
MAX_BODY = 1 << 20
MAX_SESSIONS = 50


class Session:
    """State of one open browser tab."""

    def __init__(self):
        self.lock = threading.RLock()
        self.seq, self.graph, self.codes = -1, None, {}
        self.strands, self.scheduler = [], Scheduler()


class App:
    def __init__(self, db_path=ROOT / "data" / "simdna.sqlite"):
        self.store, self.sessions, self.lock = RunStore(db_path), OrderedDict(), threading.Lock()

    def session(self, sid):
        with self.lock:
            session = self.sessions.setdefault(sid, Session())
            self.sessions.move_to_end(sid)
            while len(self.sessions) > MAX_SESSIONS:
                self.sessions.popitem(last=False)
            return session

    def simulate(self, s, body):
        nodes, edges, seq = body.get("nodes"), body.get("edges"), body.get("seq", s.seq + 1)
        if not isinstance(seq, int):
            raise engine.GraphError("seq must be a number")
        if seq <= s.seq:
            return 409, {"error": "a newer graph was already submitted"}
        s.seq = seq
        try:
            s.graph, s.codes, s.strands, m = engine.generate(nodes, edges)
        except engine.GraphError:
            s.graph, s.codes, s.strands = None, {}, []
            s.scheduler.load([], announce=False)
            raise
        energies = kinetics.joint_energies(s.graph, s.codes)
        s.scheduler.react = lambda strand: kinetics.react(strand["nodes"], energies)
        s.scheduler.load(s.strands, announce=False)
        log = s.scheduler.log
        run_id = self.store.add(nodes, edges, m)
        if m["nodes"]:
            verb = "Generated" if m["method"] == "exhaustive" else "Search space of"
            log("info", f"{verb} {m['generated']:,} candidate strands in {m['runtimeMs']:.1f} ms")
            log("success" if m["valid"] else "warning",
                f"Reaction filter: {m['valid']:,} valid, {m['invalid']:,} terminated "
                f"({m['unique']:,} unique ignoring direction)")
            log("info", f"Strand validity {m['strandValidityRate']:.1%}, "
                        f"filtering efficiency {m['filteringEfficiency']:.1%}")
            if m["returned"] < m["unique"]:
                log("warning", f"Showing the first {m['returned']:,} of {m['unique']:,} strands")
            log("info", f"Figure: /api/runs/{run_id}/graph.png")
        s.scheduler._announce_order()
        return 200, {"runId": run_id, "strands": s.strands, "metrics": m, "scheduler": s.scheduler.state()}

    def filter(self, s, body):
        kind, selected = body.get("type"), body.get("selected")
        if not isinstance(selected, list) or not all(isinstance(x, str) for x in selected):
            raise engine.GraphError("selected must be a list of node ids")
        kept = engine.logic_filter(s.strands, s.codes, kind, selected)
        s.scheduler.load(kept, announce=False)
        if kind != "none":
            s.scheduler.log("info" if kept else "warning",
                            f"{kind.upper()} gate: {len(kept)} of {len(s.strands)} strands passed (matched on end nodes)")
        s.scheduler._announce_order()
        return 200, {"strandIds": [x["id"] for x in kept], "scheduler": s.scheduler.state()}

    def schedule(self, s, action, body):
        if action == "algorithm":
            s.scheduler.set_algorithm(body.get("algorithm"))
        else:
            {"start": s.scheduler.start, "pause": s.scheduler.pause, "reset": s.scheduler.reset}[action]()
        return 200, s.scheduler.state()


def make_handler(app):
    session_route = re.compile(r"/api/sessions/([A-Za-z0-9-]{8,64})/(simulate|filter|state|graph\.dot|"
                               r"scheduler/(start|pause|reset|algorithm))")

    run_route = re.compile(r"/api/runs/(\d{1,15})/graph\.(png|svg|dot)")

    class Handler(BaseHTTPRequestHandler):
        server_version = "SimDNA"

        def log_message(self, fmt, *args):
            if "/state" not in self.path:
                super().log_message(fmt, *args)

        def reply(self, status, payload, content_type="application/json"):
            data = payload if isinstance(payload, bytes) else json.dumps(payload).encode()
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):
            path = unquote(urlparse(self.path).path)
            if path == "/api/health":
                return self.reply(200, {"status": "ok", "maxNodes": engine.MAX_NODES})
            if path == "/api/runs":
                return self.reply(200, {"runs": app.store.recent()})
            m = run_route.fullmatch(path)
            if m:
                return self.figure(int(m[1]), m[2])
            m = session_route.fullmatch(path)
            if m and m[2] in ("state", "graph.dot"):
                s = app.session(m[1])
                with s.lock:
                    if m[2] == "state":
                        return self.reply(200, s.scheduler.state())
                    if s.graph is None:
                        return self.reply(404, {"error": "no graph yet"})
                    return self.reply(200, engine.to_dot(s.graph).encode(), "text/vnd.graphviz; charset=utf-8")
            if path.startswith("/api/"):
                return self.reply(404, {"error": "not found"})
            self.static(path)

        def figure(self, run_id, kind):
            g = app.store.graph(run_id)
            if g is None:
                return self.reply(404, {"error": "no such run"})
            try:
                if kind == "png":
                    return self.reply(200, figures.graph_png(g["nodes"], g["edges"]), "image/png")
                if kind == "svg":
                    return self.reply(200, figures.graphviz_svg(g["nodes"], g["edges"]), "image/svg+xml")
                dot = engine.to_dot(engine.build_graph(g["nodes"], g["edges"]))
                self.reply(200, dot.encode(), "text/vnd.graphviz; charset=utf-8")
            except figures.Unavailable as err:
                self.reply(501, {"error": str(err)})

        def static(self, path):
            """Serve the built UI, when `npm run build` has been run."""
            target = (DIST / path.lstrip("/")).resolve()
            if DIST not in target.parents or not target.is_file():
                target = DIST / "index.html"
            if not target.is_file():
                return self.reply(404, {"error": "UI not built. Run: npm run build"})
            self.reply(200, target.read_bytes(), mimetypes.guess_type(target.name)[0] or "application/octet-stream")

        def do_POST(self):
            m = session_route.fullmatch(urlparse(self.path).path)
            if not m or m[2] in ("state", "graph.dot"):
                return self.reply(404, {"error": "not found"})
            # Requiring JSON stops other websites from posting to this local server.
            if self.headers.get_content_type() != "application/json":
                return self.reply(415, {"error": "send application/json"})
            try:
                length = int(self.headers.get("Content-Length", 0))
                if not 0 <= length <= MAX_BODY:
                    return self.reply(413, {"error": "request too large"})
                body = json.loads(self.rfile.read(length) or b"{}")
                if not isinstance(body, dict):
                    raise ValueError("body must be an object")
                s = app.session(m[1])
                with s.lock:
                    if m[2] == "simulate":
                        result = app.simulate(s, body)
                    elif m[2] == "filter":
                        result = app.filter(s, body)
                    else:
                        result = app.schedule(s, m[3], body)
            except ValueError as err:  # includes GraphError and bad JSON
                return self.reply(400, {"error": str(err)})
            self.reply(*result)

    return Handler


def main():
    ap = argparse.ArgumentParser(description="SimDNA backend")
    ap.add_argument("--port", type=int, default=8000)
    args = ap.parse_args()
    server = ThreadingHTTPServer(("127.0.0.1", args.port), make_handler(App()))
    print(f"SimDNA backend on http://localhost:{args.port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()

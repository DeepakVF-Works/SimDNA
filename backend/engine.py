"""SimDNA core: encoding, strand generation, reaction logic and metrics.

Follows the paper's three blocks:
  Encoding backbone      -> encode_nodes / edge splints
  Reaction simulation    -> binding_matrix / generate
  Filtering and output   -> logic_filter / metrics
"""
import random
import time
from functools import lru_cache
from itertools import permutations
from math import factorial

import networkx as nx

BASES_PER_NODE = 20          # Adleman used 20-base node sequences
EXHAUSTIVE_MAX_NODES = 10    # the paper's tested range: every permutation is checked
MAX_NODES = 14               # above 10 nodes a pruned search is used
MAX_RETURNED_STRANDS = 2000  # counts stay exact; only the returned list is capped

COMPLEMENT = str.maketrans("ACGT", "TGCA")

# SantaLucia (1998) unified nearest-neighbour free energies, kcal/mol at 37 C, 1 M NaCl
NEAREST_NEIGHBOUR = {
    "AA": -1.00, "TT": -1.00, "AT": -0.88, "TA": -0.58, "CA": -1.45, "TG": -1.45,
    "GT": -1.44, "AC": -1.44, "CT": -1.28, "AG": -1.28, "GA": -1.30, "TC": -1.30,
    "CG": -2.17, "GC": -2.24, "GG": -1.84, "CC": -1.84,
}
INIT_GC, INIT_AT = 0.98, 1.03


class GraphError(ValueError):
    """The submitted graph is not usable."""


def complement(seq):
    return seq.translate(COMPLEMENT)


def build_graph(nodes, edges):
    if not isinstance(nodes, list) or not isinstance(edges, list):
        raise GraphError("nodes and edges must be lists")
    if len(nodes) > MAX_NODES:
        raise GraphError(f"Graph has {len(nodes)} nodes; the maximum is {MAX_NODES}")
    g = nx.Graph()
    for n in nodes:
        if not isinstance(n, dict) or not isinstance(n.get("id"), str) or not n["id"]:
            raise GraphError("every node needs a text id")
        if n["id"] in g:
            raise GraphError(f"duplicate node id {n['id']}")
        g.add_node(n["id"], label=str(n.get("label", n["id"]))[:100])
    for e in edges:
        if not isinstance(e, dict) or not isinstance(e.get("from"), str) or not isinstance(e.get("to"), str):
            raise GraphError("every edge needs text 'from' and 'to' ids")
        if e["from"] not in g or e["to"] not in g:
            raise GraphError(f"edge {e['from']}-{e['to']} refers to a missing node")
        if e["from"] == e["to"]:
            raise GraphError("self-loops are not allowed")
        g.add_edge(e["from"], e["to"])
    return g


@lru_cache(maxsize=None)
def _sequence_library():
    """Fixed-length, mutually distant sequences. Seeded, so encodings are repeatable."""
    rng, library = random.Random(1994), []
    while len(library) < MAX_NODES:
        half = BASES_PER_NODE // 2
        # 5 G/C in each half keeps binding strengths comparable
        parts = []
        for _ in range(2):
            s = [rng.choice("GC") for _ in range(5)] + [rng.choice("AT") for _ in range(half - 5)]
            rng.shuffle(s)
            parts.append("".join(s))
        seq = "".join(parts)
        if all(sum(a != b for a, b in zip(seq, other)) >= 10 for other in library):
            library.append(seq)
    return tuple(library)


def encode_nodes(g):
    return dict(zip(g.nodes, _sequence_library()))


def edge_splint(seq_a, seq_b):
    """Linker complementary to the end of A and the start of B (Adleman's edge strand)."""
    half = BASES_PER_NODE // 2
    return complement(seq_a[half:] + seq_b[:half])


def binding_matrix(g, codes):
    """binds[i][j] is True when some edge splint holds node i next to node j."""
    splints = set()
    for a, b in g.edges:
        splints.add(edge_splint(codes[a], codes[b]))
        splints.add(edge_splint(codes[b], codes[a]))
    ids = list(g.nodes)
    return [[i != j and edge_splint(codes[a], codes[b]) in splints for j, b in enumerate(ids)]
            for i, a in enumerate(ids)]


def duplex_energy(seq):
    dg = sum(NEAREST_NEIGHBOUR[seq[i:i + 2]] for i in range(len(seq) - 1))
    return dg + sum(INIT_GC if end in "GC" else INIT_AT for end in (seq[0], seq[-1]))


def strand_energy(path, codes):
    """Total free energy of the splints holding a path together (lower = more stable)."""
    half = BASES_PER_NODE // 2
    return round(sum(duplex_energy(codes[a][half:] + codes[b][:half]) for a, b in zip(path, path[1:])), 2)


def _exhaustive(n, binds):
    """The paper's method: make every permutation, then keep those whose joints all bind."""
    valid, kept = 0, []
    for p in permutations(range(n)):
        prev = p[0]
        for cur in p[1:]:
            if not binds[prev][cur]:
                break
            prev = cur
        else:
            valid += 1
            # A path and its reverse are the same undirected path: keep one for display.
            if p[0] <= p[-1] and len(kept) < MAX_RETURNED_STRANDS:
                kept.append(p)
    return valid, kept


def _pruned(n, binds):
    """Dynamic-programming count plus pruned listing, for graphs too large to enumerate."""
    neighbours = [[j for j in range(n) if binds[i][j]] for i in range(n)]
    full = (1 << n) - 1

    @lru_cache(maxsize=None)
    def ways(node, visited):
        if visited == full:
            return 1
        return sum(ways(j, visited | 1 << j) for j in neighbours[node] if not visited >> j & 1)

    valid, kept = sum(ways(i, 1 << i) for i in range(n)), []

    def walk(path, visited):
        if len(kept) >= MAX_RETURNED_STRANDS:
            return
        if visited == full:
            if path[0] <= path[-1]:
                kept.append(tuple(path))
            return
        for j in neighbours[path[-1]]:
            if not visited >> j & 1 and ways(j, visited | 1 << j):
                walk(path + [j], visited | 1 << j)

    for i in range(n):
        if ways(i, 1 << i):
            walk([i], 1 << i)
    return valid, kept


def generate(nodes, edges):
    """Run encoding, generation and reaction filtering. Returns strands and metrics."""
    g = build_graph(nodes, edges)
    ids, n = list(g.nodes), g.number_of_nodes()
    codes = encode_nodes(g)
    started = time.perf_counter()
    if n == 0:
        valid, kept, method = 0, [], "none"
    else:
        binds = binding_matrix(g, codes)
        method = "exhaustive" if n <= EXHAUSTIVE_MAX_NODES else "pruned"
        valid, kept = (_exhaustive if method == "exhaustive" else _pruned)(n, binds)
    runtime_ms = (time.perf_counter() - started) * 1000

    now = int(time.time() * 1000)
    strands = []
    for i, p in enumerate(kept):
        path = [ids[k] for k in p]
        strands.append({
            "id": f"strand-{i}",
            "path": "-".join(g.nodes[k]["label"] for k in path),
            "nodes": path,
            "weight": n,
            "status": "queued",
            "timestamp": now,
            "sequence": "".join(codes[k] for k in path),
            "energy": strand_energy(path, codes),
        })
    total = factorial(n) if n else 0
    unique = valid if n <= 1 else valid // 2
    return g, codes, strands, {
        "nodes": n, "edges": g.number_of_edges(), "method": method,
        "generated": total, "valid": valid, "invalid": total - valid, "unique": unique,
        "returned": len(strands),
        "strandValidityRate": valid / total if total else 0.0,       # paper Eq. (1)
        "filteringEfficiency": (total - valid) / total if total else 0.0,  # paper Eq. (2)
        "runtimeMs": round(runtime_ms, 3),                           # paper's RP
    }


def logic_filter(strands, codes, kind, selected):
    """AND / OR / NOT gates acting on a strand's two exposed ends.

    Splints cover the inside of an assembled strand, so an input can only bind the first or
    last node. Adleman's experiment likewise selected strands by their end nodes.
      AND  every selected node is an end      OR  at least one is      NOT  none is
    """
    if kind not in ("none", "and", "or", "not"):
        raise GraphError("filter must be none, and, or, not")
    if kind == "none" or not selected:
        return list(strands)
    if any(s not in codes for s in selected):
        raise GraphError("filter refers to a missing node")
    probes = [complement(codes[s]) for s in selected]

    def binds(strand, probe):
        seq = strand["sequence"]
        return complement(probe) in (seq[:BASES_PER_NODE], seq[-BASES_PER_NODE:])

    gate = {"and": all, "or": any, "not": lambda hits: not any(hits)}[kind]
    return [s for s in strands if gate([binds(s, p) for p in probes])]


def to_dot(g):
    """Graphviz source for the current graph."""
    def q(text):
        return '"' + text.replace("\\", "\\\\").replace('"', '\\"').replace("\n", " ") + '"'
    lines = ["graph SimDNA {"]
    lines += [f"  {q(n)} [label={q(d['label'])}];" for n, d in g.nodes(data=True)]
    lines += [f"  {q(a)} -- {q(b)};" for a, b in g.edges]
    return "\n".join(lines + ["}", ""])

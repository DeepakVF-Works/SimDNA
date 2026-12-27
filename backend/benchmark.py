"""Measured precision, recall and F1. Run:  npm run benchmark

Truth for every candidate comes from NetworkX adjacency, separately from the DNA model.
  Ideal filter      the exact binding check used by the app
  Kinetic, T C      a strand counts as detected when at least half its simulated copies
                    are fully assembled at the end of the reaction
Results are written exactly as measured.
"""
import argparse
import json
import random
from concurrent.futures import ProcessPoolExecutor
from itertools import permutations
from pathlib import Path

from . import engine, figures, kinetics

OUT = Path(__file__).resolve().parent / "data" / "benchmark"


def random_graph(n, rng, probability=0.5):
    nodes = [{"id": str(i), "label": str(i)} for i in range(n)]
    return nodes, [{"from": str(a), "to": str(b)} for a in range(n) for b in range(a + 1, n)
                   if rng.random() < probability]


def score(predicted, actual):
    tp = sum(p and a for p, a in zip(predicted, actual))
    fp = sum(p and not a for p, a in zip(predicted, actual))
    fn = sum(a and not p for p, a in zip(predicted, actual))
    precision = tp / (tp + fp) if tp + fp else None
    recall = tp / (tp + fn) if tp + fn else None
    f1 = 2 * tp / (2 * tp + fp + fn) if tp + fp + fn else None
    return {"tp": tp, "fp": fp, "fn": fn, "precision": precision, "recall": recall, "f1": f1}


def _kinetic(graphs, celsius, copies, seed):
    """Detected / not detected for every candidate at one temperature."""
    rng, out = random.Random(f"{seed}-{celsius}"), []
    for nodes, edges in graphs:
        g = engine.build_graph(nodes, edges)
        energies = kinetics.joint_energies(g, engine.encode_nodes(g), celsius)
        out += [2 * kinetics.react(p, energies, celsius, copies, rng=rng)["assembled"] >= copies
                for p in permutations(g.nodes)]
    return out


def accuracy(sizes=(4, 5, 6), graphs=4, temperatures=(35, 37, 39, 41, 43), copies=20, seed=2026):
    rng = random.Random(seed)
    samples = [random_graph(n, rng) for n in sizes for _ in range(graphs)]
    actual, ideal = [], []
    for nodes, edges in samples:
        g = engine.build_graph(nodes, edges)
        binds = engine.binding_matrix(g, engine.encode_nodes(g))
        for p in permutations(range(len(nodes))):
            actual.append(all(g.has_edge(str(a), str(b)) for a, b in zip(p, p[1:])))
            ideal.append(all(binds[a][b] for a, b in zip(p, p[1:])))
    rows = [{"method": "Ideal filter", **score(ideal, actual)}]
    if temperatures:
        with ProcessPoolExecutor(max_workers=min(4, len(temperatures))) as pool:
            jobs = [pool.submit(_kinetic, samples, t, copies, seed) for t in temperatures]
            rows += [{"method": f"Kinetic, {t} C", **score(j.result(), actual)}
                     for t, j in zip(temperatures, jobs)]
    return {"candidates": len(actual), "valid": sum(actual), "rows": rows}


def performance(sizes=range(4, 11), seed=2026):
    rng = random.Random(seed)
    return [engine.generate(*random_graph(n, rng))[3] for n in sizes]


def main():
    argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter).parse_args()
    result = {"accuracy": accuracy(), "performance": performance()}
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "benchmark.json").write_text(json.dumps(result, indent=2))
    a, pct = result["accuracy"], lambda v: "    n/a" if v is None else f"{v:7.1%}"
    print(f"{a['candidates']:,} candidate strands, {a['valid']:,} truly valid\n")
    print(f"{'Method':<16}{'Precision':>10}{'Recall':>10}{'F1':>10}")
    for r in a["rows"]:
        print(f"{r['method']:<16}{pct(r['precision']):>10}{pct(r['recall']):>10}{pct(r['f1']):>10}")
    print(f"\n{'Nodes':<7}{'Generated':>12}{'Valid':>10}{'SVR':>9}{'FE':>9}{'Runtime ms':>13}")
    for r in result["performance"]:
        print(f"{r['nodes']:<7}{r['generated']:>12,}{r['valid']:>10,}{r['strandValidityRate']:>9.1%}"
              f"{r['filteringEfficiency']:>9.1%}{r['runtimeMs']:>13.2f}")
    try:
        (OUT / "performance.png").write_bytes(figures.performance_png(result["performance"]))
    except figures.Unavailable as err:
        print(err)
    print(f"\nSaved in {OUT}")


if __name__ == "__main__":
    main()

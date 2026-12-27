"""Matplotlib figures and optional Graphviz rendering."""
import io
import shutil
import subprocess

from . import engine


class Unavailable(RuntimeError):
    """A drawing tool is not installed."""


def _figure(width, height):
    try:
        from matplotlib.backends.backend_agg import FigureCanvasAgg
        from matplotlib.figure import Figure
    except ImportError:
        raise Unavailable("Matplotlib is not installed. Run: npm run setup") from None
    fig = Figure(figsize=(width, height), layout="constrained")
    FigureCanvasAgg(fig)
    return fig


def _png(fig):
    out = io.BytesIO()
    fig.savefig(out, format="png", dpi=150)
    return out.getvalue()


def graph_png(nodes, edges):
    """The graph as laid out in the app, with its first valid strand highlighted."""
    import networkx as nx
    g, _, strands, m = engine.generate(nodes, edges)
    fig = _figure(7, 5)
    ax = fig.add_subplot()
    try:
        pos = {n["id"]: (float(n["x"]), -float(n["y"])) for n in nodes}
    except (KeyError, TypeError, ValueError):
        pos = nx.circular_layout(g)
    path = strands[0]["nodes"] if strands else []
    nx.draw_networkx_edges(g, pos, ax=ax, edge_color="#9aa3b2", width=1.5)
    if path:
        nx.draw_networkx_edges(g, pos, ax=ax, edgelist=list(zip(path, path[1:])), edge_color="#2453c5", width=3)
    if g.nodes:
        nx.draw_networkx_nodes(g, pos, ax=ax, node_color="#55b685", node_size=700)
        nx.draw_networkx_labels(g, pos, ax=ax, font_color="white",
                                labels={n: d["label"].replace("$", r"\$") for n, d in g.nodes(data=True)})
    title = f"{m['valid']:,} valid of {m['generated']:,} candidate strands"
    if strands:
        title += f"\nshown: {strands[0]['path']}".replace("$", r"\$")
    ax.set_title(title)
    ax.margins(0.15)
    ax.set_axis_off()
    return _png(fig)


def graphviz_svg(nodes, edges):
    if not shutil.which("dot"):
        raise Unavailable("Graphviz is not installed. On a Mac: brew install graphviz")
    dot = engine.to_dot(engine.build_graph(nodes, edges))
    return subprocess.run(["dot", "-Tsvg"], input=dot.encode(), capture_output=True, check=True, timeout=20).stdout


def performance_png(rows):
    fig = _figure(10, 4)
    n = [r["nodes"] for r in rows]
    left, right = fig.subplots(1, 2)
    left.plot(n, [100 * r["filteringEfficiency"] for r in rows], marker="o", color="#2453c5", label="Filtering efficiency")
    left.plot(n, [100 * r["strandValidityRate"] for r in rows], marker="s", color="#c2571a", label="Strand validity rate")
    left.set(title="Validity and filtering", xlabel="Nodes", ylabel="% of generated strands", ylim=(-3, 103))
    left.legend(frameon=False)
    right.plot(n, [r["runtimeMs"] for r in rows], marker="o", color="#2453c5")
    right.set(title="Runtime", xlabel="Nodes", ylabel="Milliseconds (log scale)", yscale="log")
    for ax in (left, right):
        ax.spines[["top", "right"]].set_visible(False)
        ax.grid(axis="y", alpha=0.25)
    return _png(fig)

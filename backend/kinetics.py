"""Reaction speeds: a Gillespie simulation of splints binding and unbinding.

Each joint of a strand is held by an edge splint whose two 10-base halves must both
stay bound, so the weaker half sets the unbinding rate:
    binding rate    = K_ON * CONCENTRATION
    unbinding rate  = K_ON * exp(dG / RT)
Enthalpy/entropy values are SantaLucia (1998), 1 M NaCl. The rate constant is a typical
textbook value, so times are indicative and not laboratory predictions.
"""
import math
import random

from .engine import BASES_PER_NODE, complement

K_ON = 1e6             # per molar per second
CONCENTRATION = 1e-6   # molar
R = 1.987e-3           # kcal / (mol K)
TEMPERATURE = 37.0     # Celsius
DURATION = 10.0        # simulated seconds
COPIES = 100           # molecules of each strand
HALF = BASES_PER_NODE // 2

# pair: (enthalpy kcal/mol, entropy cal/(mol K))
_BASE = {"AA": (-7.9, -22.2), "AT": (-7.2, -20.4), "TA": (-7.2, -21.3), "CA": (-8.5, -22.7),
         "GT": (-8.4, -22.4), "CT": (-7.8, -21.0), "GA": (-8.2, -22.2), "CG": (-10.6, -27.2),
         "GC": (-9.8, -24.4), "GG": (-8.0, -19.9)}
STACKS = {**_BASE, **{complement(k)[::-1]: v for k, v in _BASE.items()}}
INIT_GC, INIT_AT = (0.1, -2.8), (2.3, 4.1)


def half_energy(site, probe_target, celsius):
    """Free energy of a splint half made for `probe_target` sitting on `site`.

    Only stacks where both neighbouring bases match contribute.
    """
    match = [a == b for a, b in zip(site, probe_target)]
    terms = [STACKS[site[i:i + 2]] for i in range(len(site) - 1) if match[i] and match[i + 1]]
    terms += [INIT_GC if site[i] in "GC" else INIT_AT for i in (0, -1)]
    kelvin = celsius + 273.15
    return sum(h for h, _ in terms) - kelvin * sum(s for _, s in terms) / 1000


def joint_energies(g, codes, celsius=TEMPERATURE):
    """Best available splint for every ordered node pair, including wrong pairs."""
    splints = [(codes[a][HALF:], codes[b][:HALF]) for x, y in g.edges for a, b in ((x, y), (y, x))]
    return {(a, b): min((max(half_energy(codes[a][HALF:], left, celsius),
                             half_energy(codes[b][:HALF], right, celsius))
                         for left, right in splints), default=math.inf)
            for a in g.nodes for b in g.nodes if a != b}


def react(path, energies, celsius=TEMPERATURE, copies=COPIES, duration=DURATION, rng=None):
    """Simulate `copies` molecules of one strand. Returns yield and mean assembly time."""
    rng = rng or random.Random("-".join(path))
    on, rt = K_ON * CONCENTRATION, R * (celsius + 273.15)
    off = [K_ON * math.exp(min(energies[pair] / rt, 50)) for pair in zip(path, path[1:])]
    if any(math.isinf(energies[pair]) for pair in zip(path, path[1:])):
        return {"copies": copies, "assembled": 0, "meanTime": None}
    assembled, times = 0, []
    for _ in range(copies):
        bound, t, first = [False] * len(off), 0.0, 0.0 if not off else None
        while off:
            rates = [off[i] if b else on for i, b in enumerate(bound)]
            total = sum(rates)
            t += rng.expovariate(total)
            if t > duration:
                break
            pick, i = rng.random() * total, 0
            while i < len(rates) - 1 and pick >= rates[i]:
                pick -= rates[i]
                i += 1
            bound[i] = not bound[i]
            if first is None and all(bound):
                first = t
        assembled += all(bound)
        if first is not None:
            times.append(first)
    return {"copies": copies, "assembled": assembled,
            "meanTime": sum(times) / len(times) if times else None}

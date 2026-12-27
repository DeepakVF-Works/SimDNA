# SimDNA

A software-based simulation framework for DNA computing and molecular logic systems.

SimDNA solves the Hamiltonian Path problem the way a DNA computer would: it encodes graph nodes as DNA strands, generates every candidate path, and filters out those that cannot bind.

![SimDNA running](docs/app.jpg)

## Features

- Interactive graph editor with random graphs, undo and redo
- DNA strand encoding, generation and reaction filtering
- AND, OR and NOT gates
- FCFS and priority scheduling with simulated memory
- Reaction speed simulation (Gillespie) and strand stability scores
- Matplotlib and Graphviz figures
- SQLite storage and an accuracy and runtime benchmark

## Run it

Needs Node.js and Python 3.9 or newer. Graphviz is optional.

```sh
npm install
npm run setup      # Python packages, in backend/.venv
npm start          # builds the UI and serves everything on http://localhost:8000
```

For development, run `npm run backend` and `npm run dev` in two terminals and open http://localhost:8080.

```sh
npm test           # backend tests
npm run benchmark  # precision, recall, F1, validity and runtime
```

| Valid path on a graph | Validity, filtering and runtime |
|---|---|
| ![Graph figure](docs/graph.png) | ![Performance figure](docs/performance.png) |

## How to use

1. **Build a graph.** Add nodes and edges in the sidebar, or click **Random**. Drag nodes to move them.
2. **Read the strands.** Valid paths appear under **DNA Strands** whenever the graph changes.
3. **Filter them.** Click one or more nodes, choose AND, OR or NOT, then click **Apply Filter**.
4. **Run the scheduler.** Choose FCFS or Priority and click **Start**. The active path is highlighted on the graph.
5. **Check the results.** **Event Logs** shows the counts, validity, filtering efficiency, reaction results and a link to the figure.
6. **Keep your work.** Use **Save**, **Load**, **Export .sqlite** and **Import** in the database panel.

### Example

The default graph is a square with edges 0-1, 1-2, 2-3 and 3-0.

| Measure | Result |
|---|---|
| Candidate strands (4!) | 24 |
| Valid Hamiltonian paths | 8 |
| Unique paths, ignoring direction | 4 |
| Strand validity rate | 33.3% |
| Filtering efficiency | 66.7% |

## Project structure

```text
SimDNA/
├── backend/          Python simulation engine, HTTP API and tests
├── docs/             README images
├── public/           static files
├── src/
│   ├── components/   UI panels and graph canvas
│   ├── hooks/        graph editing and simulation state
│   └── lib/          backend client and browser database
├── package.json      commands and UI packages
└── vite.config.ts    development server settings
```

## Backend

| File | Role |
|---|---|
| `backend/engine.py` | 20-base strand encoding, permutation generation, binding check, AND/OR/NOT gates, stability score, metrics |
| `backend/scheduler.py` | FCFS and priority scheduling, strand termination, simulated memory |
| `backend/kinetics.py` | Gillespie simulation of splints binding and unbinding |
| `backend/figures.py` | Matplotlib figures, optional Graphviz SVG |
| `backend/benchmark.py` | Measured precision, recall, F1, validity and runtime |
| `backend/store.py` | SQLite history of every simulation run (`backend/data/simdna.sqlite`) |
| `backend/server.py` | HTTP API on localhost only |

- Up to 10 nodes, every permutation is generated and checked. For 11 to 14 nodes a pruned search gives exact counts.
- At most 2,000 strands are listed; the counts are always exact.
- Strand validity rate = valid / generated. Filtering efficiency = invalid / generated.
- Stability uses SantaLucia (1998) nearest-neighbour energies.
- AND/OR/NOT gates act on the two end nodes of a strand, because splints cover the inside.
- Reaction rates use a typical textbook binding constant, so times are indicative, not laboratory predictions.
- `GET /api/runs` lists recent runs. `GET /api/runs/<id>/graph.png` is the Matplotlib figure; `.dot` is Graphviz source and `.svg` needs Graphviz installed.
- Benchmark numbers are measured by this code and are separate from the results in the paper.

## Built with

React, TypeScript, Vite, Tailwind CSS, shadcn/ui, Python, NetworkX, Matplotlib and SQLite.

The UI was first created with Lovable. The Python backend was added after the paper was published, and was developed with AI assistance.

## Paper

Deepak VF, the owner of this repository, is the third author of the paper.

K. R. Vaishak, S. Jagadeeswaran, V.F.Deepak , and P. Selvam, "SimDNA: A Software-Based Simulation Framework for DNA Computing and Molecular Logic Systems," in *2026 2nd International Conference on Innovations in Mechanical, Robotics, Computing and Biomedical Engineering (ICIMRBE)*, Ernakulam, India, Aug 2026. IEEE. https://doi.org/10.1109/ICIMRBE70745.2026.11710003

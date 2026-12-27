"""SQLite history of simulation runs."""
import json
import sqlite3
import threading
import time
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at INTEGER NOT NULL,
  graph_json TEXT NOT NULL,
  node_count INTEGER NOT NULL, edge_count INTEGER NOT NULL,
  method TEXT NOT NULL,
  generated INTEGER NOT NULL, valid INTEGER NOT NULL, invalid INTEGER NOT NULL,
  strand_validity_rate REAL NOT NULL, filtering_efficiency REAL NOT NULL,
  runtime_ms REAL NOT NULL
);
"""


class RunStore:
    def __init__(self, path):
        if str(path) != ":memory:":
            Path(path).parent.mkdir(parents=True, exist_ok=True)
        self.lock = threading.Lock()
        self.db = sqlite3.connect(str(path), check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        self.db.executescript(SCHEMA)

    def add(self, nodes, edges, m):
        # factorials above 20! overflow SQLite integers; MAX_NODES keeps us below that
        with self.lock, self.db:
            cur = self.db.execute(
                "INSERT INTO runs (created_at,graph_json,node_count,edge_count,method,generated,valid,"
                "invalid,strand_validity_rate,filtering_efficiency,runtime_ms) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                (int(time.time() * 1000), json.dumps({"nodes": nodes, "edges": edges}), m["nodes"], m["edges"],
                 m["method"], m["generated"], m["valid"], m["invalid"], m["strandValidityRate"],
                 m["filteringEfficiency"], m["runtimeMs"]))
            return cur.lastrowid

    def graph(self, run_id):
        with self.lock:
            row = self.db.execute("SELECT graph_json FROM runs WHERE id = ?", (run_id,)).fetchone()
        return json.loads(row["graph_json"]) if row else None

    def recent(self, limit=50):
        with self.lock:
            return [dict(r) for r in self.db.execute("SELECT * FROM runs ORDER BY id DESC LIMIT ?", (limit,))]

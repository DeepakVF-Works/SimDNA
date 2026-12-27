// ============= SQLite (sql.js) database layer =============
// Runs SQLite entirely in the browser via WebAssembly.
// - Persists to IndexedDB (so data survives reloads)
// - Exports a real .sqlite file you can open in DB Browser for SQLite
// - Imports a .sqlite file back into the app

import initSqlJs, { Database, SqlJsStatic } from "sql.js";
// Bundle the wasm with Vite so it works in preview without relying on the network.
import sqlWasmUrl from "sql.js/dist/sql-wasm.wasm?url";
import { GraphNode, GraphEdge, DNAStrand } from "@/types/graph";

let SQL: SqlJsStatic | null = null;
let db: Database | null = null;
let initPromise: Promise<SqlJsStatic> | null = null;

async function getSQL(): Promise<SqlJsStatic> {
  if (SQL) return SQL;
  if (!initPromise) {
    initPromise = (async () => {
      try {
        return await initSqlJs({
          locateFile: (file: string) =>
            file.endsWith(".wasm") ? sqlWasmUrl : `https://sql.js.org/dist/${file}`,
        });
      } catch (err) {
        console.warn("[sql.js] bundled wasm failed, falling back to CDN", err);
        return await initSqlJs({
          locateFile: (file: string) => `https://sql.js.org/dist/${file}`,
        });
      }
    })();
  }
  SQL = await initPromise;
  return SQL;
}

const IDB_NAME = "simdna-db";
const IDB_STORE = "kv";
const IDB_KEY = "sqlite-bytes";

// ---- IndexedDB helpers (tiny wrapper, no extra deps) ----
function idbOpen(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(IDB_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function idbGet(): Promise<Uint8Array | null> {
  const d = await idbOpen();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(IDB_STORE, "readonly");
    const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
    req.onsuccess = () => resolve((req.result as Uint8Array) ?? null);
    req.onerror = () => reject(req.error);
  });
}
async function idbPut(bytes: Uint8Array): Promise<void> {
  const d = await idbOpen();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).put(bytes, IDB_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ---- Schema ----
const SCHEMA = `
CREATE TABLE IF NOT EXISTS nodes (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  x REAL NOT NULL,
  y REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS edges (
  from_id TEXT NOT NULL,
  to_id TEXT NOT NULL,
  PRIMARY KEY (from_id, to_id)
);
CREATE TABLE IF NOT EXISTS strands (
  id TEXT PRIMARY KEY,
  path TEXT NOT NULL,
  weight INTEGER NOT NULL,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at INTEGER NOT NULL,
  node_count INTEGER NOT NULL,
  edge_count INTEGER NOT NULL,
  strand_count INTEGER NOT NULL,
  notes TEXT
);
`;

export async function getDB(): Promise<Database> {
  if (db) return db;
  const sql = await getSQL();
  const existing = await idbGet().catch(() => null);
  db = existing ? new sql.Database(existing) : new sql.Database();
  db.run(SCHEMA);
  return db;
}

export async function persist(): Promise<void> {
  if (!db) return;
  await idbPut(db.export());
}

// ---- High-level operations ----
export async function saveGraph(
  nodes: GraphNode[],
  edges: GraphEdge[],
  strands: DNAStrand[]
): Promise<void> {
  const d = await getDB();
  d.run("BEGIN");
  try {
    d.run("DELETE FROM nodes");
    d.run("DELETE FROM edges");
    d.run("DELETE FROM strands");

    const nStmt = d.prepare("INSERT INTO nodes (id,label,x,y) VALUES (?,?,?,?)");
    nodes.forEach((n) => nStmt.run([n.id, n.label, n.x, n.y]));
    nStmt.free();

    const eStmt = d.prepare("INSERT OR IGNORE INTO edges (from_id,to_id) VALUES (?,?)");
    edges.forEach((e) => eStmt.run([e.from, e.to]));
    eStmt.free();

    const sStmt = d.prepare(
      "INSERT INTO strands (id,path,weight,status,created_at) VALUES (?,?,?,?,?)"
    );
    strands.forEach((s) =>
      sStmt.run([s.id, s.path, s.weight, s.status, s.timestamp])
    );
    sStmt.free();

    d.run(
      "INSERT INTO runs (created_at,node_count,edge_count,strand_count,notes) VALUES (?,?,?,?,?)",
      [Date.now(), nodes.length, edges.length, strands.length, "saved from UI"]
    );
    d.run("COMMIT");
  } catch (err) {
    d.run("ROLLBACK");
    throw err;
  }
  await persist();
}

export interface LoadedGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export async function loadGraph(): Promise<LoadedGraph> {
  const d = await getDB();
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];

  const nRes = d.exec("SELECT id,label,x,y FROM nodes");
  if (nRes[0]) {
    nRes[0].values.forEach((row) => {
      nodes.push({
        id: String(row[0]),
        label: String(row[1]),
        x: Number(row[2]),
        y: Number(row[3]),
      });
    });
  }
  const eRes = d.exec("SELECT from_id,to_id FROM edges");
  if (eRes[0]) {
    eRes[0].values.forEach((row) => {
      edges.push({ from: String(row[0]), to: String(row[1]) });
    });
  }
  return { nodes, edges };
}

// ---- File export / import (DB Browser for SQLite compatible) ----
export async function exportSqliteFile(filename = "simdna.sqlite"): Promise<void> {
  const d = await getDB();
  const bytes = d.export();
  // Copy into a fresh ArrayBuffer to avoid the SharedArrayBuffer/Uint8Array<ArrayBufferLike> mismatch.
  const buf = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buf).set(bytes);
  const blob = new Blob([buf], { type: "application/x-sqlite3" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function importSqliteFile(file: File): Promise<void> {
  const sql = await getSQL();
  const buf = new Uint8Array(await file.arrayBuffer());
  if (db) db.close();
  db = new sql.Database(buf);
  db.run(SCHEMA);
  await persist();
}

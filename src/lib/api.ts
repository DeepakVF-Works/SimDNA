// Client for the SimDNA Python backend (backend/server.py).
import { DNAStrand, FilterType, GraphEdge, GraphNode, LogEntry, SchedulerType } from '@/types/graph';

export interface SchedulerState {
  queue: string[];
  current: string | null;
  completed: string[];
  isRunning: boolean;
  algorithm: SchedulerType;
  logs: LogEntry[];
}

export interface SimulationResult {
  runId: number;
  strands: DNAStrand[];
  scheduler: SchedulerState;
}

// One backend session per page load. getRandomValues also works on plain http.
const sessionId = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
let seq = 0;

async function call<T>(path: string, body?: unknown): Promise<T> {
  const offline = 'Backend not reachable. Start it with: npm run backend';
  let res: Response;
  try {
    res = await fetch(`/api/sessions/${sessionId}/${path}`, body === undefined ? undefined : {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(offline);
  }
  const data = await res.json().catch(() => null);
  if (!data) throw new Error(offline);
  if (!res.ok) throw new Error(data.error ?? `Backend error ${res.status}`);
  return data as T;
}

export const api = {
  simulate: (nodes: GraphNode[], edges: GraphEdge[]) =>
    call<SimulationResult>('simulate', { nodes, edges, seq: ++seq }),
  filter: (type: FilterType, selected: string[]) =>
    call<{ strandIds: string[]; scheduler: SchedulerState }>('filter', { type, selected }),
  scheduler: (action: 'start' | 'pause' | 'reset') => call<SchedulerState>(`scheduler/${action}`, {}),
  setAlgorithm: (algorithm: SchedulerType) => call<SchedulerState>('scheduler/algorithm', { algorithm }),
  state: () => call<SchedulerState>('state'),
};

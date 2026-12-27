export interface GraphNode {
  id: string;
  label: string;
  x: number;
  y: number;
}

export interface GraphEdge {
  from: string;
  to: string;
}

export interface DNAStrand {
  id: string;
  path: string;
  nodes: string[];
  weight: number;
  status: 'queued' | 'running' | 'completed';
  timestamp: number;
}

export type FilterType = 'none' | 'and' | 'or' | 'not';
export type SchedulerType = 'fcfs' | 'priority';

export interface LogEntry {
  id: string;
  timestamp: number;
  type: 'info' | 'success' | 'warning' | 'error';
  message: string;
}

export interface GraphState {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface RandomGraphConfig {
  nodeCount: number;
  edgeProbability: number;
}
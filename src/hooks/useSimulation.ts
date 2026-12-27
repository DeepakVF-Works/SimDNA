import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DNAStrand, FilterType, GraphEdge, GraphNode, LogEntry, SchedulerType } from '@/types/graph';
import { api, SchedulerState } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';

const IDLE: SchedulerState = {
  queue: [], current: null, completed: [], isRunning: false, algorithm: 'fcfs', logs: [],
};

// Strand generation, reaction filtering and scheduling, all run by the backend.
export const useSimulation = (nodes: GraphNode[], edges: GraphEdge[]) => {
  const { toast } = useToast();
  const [strands, setStrands] = useState<DNAStrand[]>([]);
  const [filteredIds, setFilteredIds] = useState<string[]>([]);
  const [scheduler, setScheduler] = useState<SchedulerState>(IDLE);
  const [clientLogs, setClientLogs] = useState<LogEntry[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [noPaths, setNoPaths] = useState(false); // true only when the backend confirmed it
  const [filterType, setFilterTypeState] = useState<FilterType>('none');

  const graphRef = useRef({ nodes, edges });
  graphRef.current = { nodes, edges };
  const schedulerRef = useRef(scheduler);
  schedulerRef.current = scheduler;
  const requestRef = useRef(0);   // newest simulate request
  const versionRef = useRef(0);   // bumped by every action, so late polls are ignored

  const report = useCallback((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    const now = Date.now();
    setClientLogs([{ id: `client-${now}`, timestamp: now, type: 'error', message }]);
    toast({ title: 'Simulation error', description: message, variant: 'destructive' });
  }, [toast]);

  const generateStrands = useCallback(async () => {
    const request = ++requestRef.current;
    versionRef.current++;
    setIsGenerating(true);
    try {
      const { nodes, edges } = graphRef.current;
      const result = await api.simulate(nodes, edges);
      if (request !== requestRef.current) return;
      versionRef.current++;
      setStrands(result.strands);
      setNoPaths(result.strands.length === 0);
      setFilteredIds(result.strands.map(s => s.id));
      setScheduler(result.scheduler);
      setClientLogs([]);
    } catch (error) {
      if (request !== requestRef.current) return;
      setStrands([]);
      setNoPaths(false);
      setFilteredIds([]);
      setScheduler(prev => ({ ...IDLE, algorithm: prev.algorithm, logs: prev.logs }));
      report(error);
    } finally {
      if (request === requestRef.current) setIsGenerating(false);
    }
  }, [report]);

  // Regenerate when the graph's structure changes. Dragging a node does not count.
  const structure = JSON.stringify([nodes.map(n => [n.id, n.label]), edges.map(e => [e.from, e.to])]);
  const firstRun = useRef(true);
  useEffect(() => {
    const { isRunning, current, completed } = schedulerRef.current;
    if (!firstRun.current && (isRunning || current || completed.length > 0)) {
      toast({ title: 'Graph changed — queue reset', description: 'Scheduler cleared due to graph modifications' });
    }
    firstRun.current = false;
    const timer = setTimeout(generateStrands, 300);
    return () => clearTimeout(timer);
  }, [structure, generateStrands, toast]);

  const act = useCallback(async (request: () => Promise<SchedulerState>) => {
    const version = ++versionRef.current;
    try {
      const state = await request();
      if (version === versionRef.current) {
        setScheduler(state);
        setClientLogs([]);
      }
    } catch (error) {
      report(error);
    }
  }, [report]);

  const applyFilter = useCallback((selected: string[], type: FilterType) =>
    act(async () => {
      const request = requestRef.current;
      const result = await api.filter(type, selected);
      if (request === requestRef.current) setFilteredIds(result.strandIds);
      return result.scheduler;
    }), [act]);

  const setFilterType = useCallback((type: FilterType) => {
    setFilterTypeState(type);
    if (type === 'none') applyFilter([], type);
  }, [applyFilter]);

  // Follow the backend scheduler while it runs.
  useEffect(() => {
    if (!scheduler.isRunning) return;
    let stopped = false;
    const timer = setInterval(async () => {
      const version = versionRef.current;
      try {
        const state = await api.state();
        if (!stopped && version === versionRef.current) setScheduler(state);
      } catch (error) {
        if (stopped) return;
        setScheduler(prev => ({ ...prev, isRunning: false }));
        report(error);
      }
    }, 400);
    return () => { stopped = true; clearInterval(timer); };
  }, [scheduler.isRunning, report]);

  const byId = useMemo(() => new Map(strands.map(s => [s.id, s])), [strands]);
  const pick = (ids: string[], status: DNAStrand['status']) =>
    ids.flatMap(id => { const s = byId.get(id); return s ? [{ ...s, status }] : []; });

  return {
    strands,
    filteredStrands: pick(filteredIds, 'queued'),
    isGenerating,
    hasHamiltonianPaths: !noPaths,
    generateStrands,
    filterType,
    setFilterType,
    applyFilter: (selected: string[]) => applyFilter(selected, filterType),
    queue: pick(scheduler.queue, 'queued'),
    currentStrand: pick(scheduler.current ? [scheduler.current] : [], 'running')[0] as DNAStrand | undefined,
    completedStrands: pick(scheduler.completed, 'completed'),
    isRunning: scheduler.isRunning,
    logs: [...scheduler.logs, ...clientLogs],
    startScheduler: () => act(() => api.scheduler('start')),
    pauseScheduler: () => act(() => api.scheduler('pause')),
    resetScheduler: () => act(() => api.scheduler('reset')),
    schedulerType: scheduler.algorithm,
    setSchedulerType: (type: SchedulerType) => act(() => api.setAlgorithm(type)),
  };
};

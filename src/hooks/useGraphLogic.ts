import { useState, useCallback, useEffect } from 'react';
import { GraphNode, GraphEdge, GraphState } from '@/types/graph';
import { useToast } from '@/hooks/use-toast';

export const useGraphLogic = () => {
  const { toast } = useToast();
  const [nodes, setNodes] = useState<GraphNode[]>([
    { id: '0', label: '0', x: 200, y: 150 },
    { id: '1', label: '1', x: 350, y: 100 },
    { id: '2', label: '2', x: 500, y: 150 },
    { id: '3', label: '3', x: 350, y: 250 }
  ]);

  const [edges, setEdges] = useState<GraphEdge[]>([
    { from: '0', to: '1' },
    { from: '1', to: '2' },
    { from: '2', to: '3' },
    { from: '3', to: '0' }
  ]);

  const [isDeleteMode, setIsDeleteMode] = useState(false);
  const [hoveredItem, setHoveredItem] = useState<{type: 'node' | 'edge', id: string} | null>(null);
  const [past, setPast] = useState<GraphState[]>([]);
  const [future, setFuture] = useState<GraphState[]>([]);

  // Remember the graph as it is now, just before changing it
  const saveToHistory = useCallback(() => {
    setPast(prev => [...prev, { nodes, edges }].slice(-50));
    setFuture([]);
  }, [nodes, edges]);

  const addNode = useCallback((label: string) => {
    saveToHistory();
    const id = Date.now().toString();
    const newNode: GraphNode = {
      id,
      label,
      x: Math.random() * 400 + 200,
      y: Math.random() * 300 + 100
    };
    setNodes(prev => [...prev, newNode]);
    return id;
  }, [saveToHistory]);

  const removeNode = useCallback((nodeId: string) => {
    setNodes(prev => prev.filter(node => node.id !== nodeId));
    setEdges(prev => prev.filter(edge => edge.from !== nodeId && edge.to !== nodeId));
  }, []);

  const addEdge = useCallback((from: string, to: string) => {
    if (from === to) return; // No self-loops
    
    const edgeExists = edges.some(edge => 
      (edge.from === from && edge.to === to) || 
      (edge.from === to && edge.to === from)
    );
    
    if (!edgeExists) {
      saveToHistory();
      setEdges(prev => [...prev, { from, to }]);
    }
  }, [edges, saveToHistory]);

  const removeEdge = useCallback((from: string, to: string) => {
    setEdges(prev => prev.filter(edge => 
      !((edge.from === from && edge.to === to) || 
        (edge.from === to && edge.to === from))
    ));
  }, []);

  const updateNodePosition = useCallback((nodeId: string, x: number, y: number) => {
    setNodes(prev => prev.map(node => 
      node.id === nodeId ? { ...node, x, y } : node
    ));
  }, []);

  const undo = useCallback(() => {
    const state = past[past.length - 1];
    if (!state) return;
    setPast(past.slice(0, -1));
    setFuture([{ nodes, edges }, ...future]);
    setNodes(state.nodes);
    setEdges(state.edges);
    toast({ title: "Undone", description: "Reverted last action" });
  }, [past, future, nodes, edges, toast]);

  const redo = useCallback(() => {
    const [state, ...rest] = future;
    if (!state) return;
    setPast([...past, { nodes, edges }]);
    setFuture(rest);
    setNodes(state.nodes);
    setEdges(state.edges);
    toast({ title: "Redone", description: "Restored action" });
  }, [past, future, nodes, edges, toast]);

  const deleteNode = useCallback((nodeId: string) => {
    const node = nodes.find(n => n.id === nodeId);
    if (!node) return;
    
    saveToHistory();
    removeNode(nodeId);
    toast({ title: "Deleted", description: `Deleted node ${node.label}` });
  }, [nodes, removeNode, saveToHistory, toast]);

  const deleteEdge = useCallback((from: string, to: string) => {
    const fromNode = nodes.find(n => n.id === from);
    const toNode = nodes.find(n => n.id === to);
    if (!fromNode || !toNode) return;
    
    saveToHistory();
    removeEdge(from, to);
    toast({ title: "Deleted", description: `Deleted edge ${fromNode.label}–${toNode.label}` });
  }, [nodes, removeEdge, saveToHistory, toast]);

  const generateRandomGraph = useCallback((nodeCount: number, edgeProbability: number) => {
    saveToHistory();
    
    const randomNodes: GraphNode[] = [];
    const canvasWidth = 800;
    const canvasHeight = 600;
    const margin = 60;
    
    // Generate nodes
    for (let i = 0; i < nodeCount; i++) {
      randomNodes.push({
        id: i.toString(),
        label: i.toString(),
        x: margin + Math.random() * (canvasWidth - 2 * margin),
        y: margin + Math.random() * (canvasHeight - 2 * margin)
      });
    }
    
    // Generate edges with probability
    const randomEdges: GraphEdge[] = [];
    for (let i = 0; i < nodeCount; i++) {
      for (let j = i + 1; j < nodeCount; j++) {
        if (Math.random() < edgeProbability) {
          randomEdges.push({ from: i.toString(), to: j.toString() });
        }
      }
    }
    
    setNodes(randomNodes);
    setEdges(randomEdges);
    toast({ 
      title: "Random Graph Generated", 
      description: `Created ${nodeCount} nodes with ${randomEdges.length} edges` 
    });
  }, [saveToHistory, toast]);

  const resetGraph = useCallback(() => {
    saveToHistory();
    setNodes([
      { id: '0', label: '0', x: 200, y: 150 },
      { id: '1', label: '1', x: 350, y: 100 },
      { id: '2', label: '2', x: 500, y: 150 },
      { id: '3', label: '3', x: 350, y: 250 }
    ]);
    setEdges([
      { from: '0', to: '1' },
      { from: '1', to: '2' },
      { from: '2', to: '3' },
      { from: '3', to: '0' }
    ]);
  }, [saveToHistory]);

  const loadGraphState = useCallback((newNodes: GraphNode[], newEdges: GraphEdge[]) => {
    saveToHistory();
    setNodes(newNodes);
    setEdges(newEdges);
  }, [saveToHistory]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeydown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsDeleteMode(false);
      } else if (e.key === 'd' || e.key === 'D') {
        if (e.target === document.body) {
          e.preventDefault();
          setIsDeleteMode(prev => !prev);
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'y') {
        e.preventDefault();
        redo();
      }
    };

    document.addEventListener('keydown', handleKeydown);
    return () => document.removeEventListener('keydown', handleKeydown);
  }, [undo, redo]);

  return {
    nodes,
    edges,
    addNode,
    removeNode,
    addEdge,
    removeEdge,
    updateNodePosition,
    resetGraph,
    isDeleteMode,
    setIsDeleteMode,
    hoveredItem,
    setHoveredItem,
    deleteNode,
    deleteEdge,
    generateRandomGraph,
    undo,
    redo,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    loadGraphState
  };
};
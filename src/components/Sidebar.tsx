import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { GraphNode, GraphEdge, FilterType, SchedulerType, RandomGraphConfig, DNAStrand } from "@/types/graph";
import { Play, Pause, RotateCcw, Plus, Minus, Trash2, Shuffle, Undo, Redo } from "lucide-react";
import { RandomGraphModal } from "./RandomGraphModal";
import { DatabasePanel } from "./DatabasePanel";

interface SidebarProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  selectedNodes: Set<string>;
  onAddNode: (label: string) => void;
  onRemoveNode: (nodeId: string) => void;
  onAddEdge: (from: string, to: string) => void;
  onRemoveEdge: (from: string, to: string) => void;
  onResetGraph: () => void;
  onGenerateStrands: () => void;
  onApplyFilter: (selectedNodes: string[]) => void;
  onStartScheduler: () => void;
  onPauseScheduler: () => void;
  onResetScheduler: () => void;
  isGenerating: boolean;
  isRunning: boolean;
  filterType: FilterType;
  onFilterTypeChange: (type: FilterType) => void;
  schedulerType: SchedulerType;
  onSchedulerTypeChange: (type: SchedulerType) => void;
  isDeleteMode: boolean;
  onToggleDeleteMode: () => void;
  onGenerateRandomGraph: (nodeCount: number, edgeProbability: number) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  strands: DNAStrand[];
  onLoadFromDB: (nodes: GraphNode[], edges: GraphEdge[]) => void;
}

export const Sidebar = ({
  nodes,
  edges,
  selectedNodes,
  onAddNode,
  onRemoveNode,
  onAddEdge,
  onRemoveEdge,
  onResetGraph,
  onGenerateStrands,
  onApplyFilter,
  onStartScheduler,
  onPauseScheduler,
  onResetScheduler,
  isGenerating,
  isRunning,
  filterType,
  onFilterTypeChange,
  schedulerType,
  onSchedulerTypeChange,
  isDeleteMode,
  onToggleDeleteMode,
  onGenerateRandomGraph,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  strands,
  onLoadFromDB,
}: SidebarProps) => {
  const [newNodeLabel, setNewNodeLabel] = useState("");
  const [edgeFrom, setEdgeFrom] = useState("");
  const [edgeTo, setEdgeTo] = useState("");
  const [showRandomModal, setShowRandomModal] = useState(false);

  const handleAddNode = () => {
    if (newNodeLabel.trim()) {
      onAddNode(newNodeLabel.trim());
      setNewNodeLabel("");
    }
  };

  const handleAddEdge = () => {
    if (edgeFrom && edgeTo && edgeFrom !== edgeTo) {
      onAddEdge(edgeFrom, edgeTo);
      setEdgeFrom("");
      setEdgeTo("");
    }
  };

  const handleApplyFilter = () => {
    onApplyFilter(Array.from(selectedNodes));
  };

  const handleGenerateRandomGraph = (config: RandomGraphConfig) => {
    onGenerateRandomGraph(config.nodeCount, config.edgeProbability);
  };

  return (
    <div className="w-80 bg-card border-r border-border p-4 overflow-y-auto">
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold bg-gradient-dna bg-clip-text text-transparent">
            SimDNA
          </h1>
          <p className="text-sm text-muted-foreground">
            A Software-Based Simulation Framework for DNA Computing and Molecular Logic Systems
          </p>
        </div>

        {/* Graph Editing */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Graph Editing</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Add Node */}
            <div className="space-y-2">
              <Label htmlFor="node-label">Add Node</Label>
              <div className="flex gap-2">
                <Input
                  id="node-label"
                  value={newNodeLabel}
                  onChange={(e) => setNewNodeLabel(e.target.value)}
                  placeholder="Node label"
                  onKeyDown={(e) => e.key === 'Enter' && handleAddNode()}
                />
                <Button onClick={handleAddNode} size="sm">
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* Add Edge */}
            <div className="space-y-2">
              <Label>Add Edge</Label>
              <div className="flex gap-2">
                <Select value={edgeFrom} onValueChange={setEdgeFrom}>
                  <SelectTrigger className="flex-1">
                    <SelectValue placeholder="From" />
                  </SelectTrigger>
                  <SelectContent>
                    {nodes.map(node => (
                      <SelectItem key={node.id} value={node.id}>
                        {node.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={edgeTo} onValueChange={setEdgeTo}>
                  <SelectTrigger className="flex-1">
                    <SelectValue placeholder="To" />
                  </SelectTrigger>
                  <SelectContent>
                    {nodes.map(node => (
                      <SelectItem key={node.id} value={node.id}>
                        {node.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button onClick={handleAddEdge} size="sm">
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* Current Graph Info */}
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Nodes:</span>
                <Badge variant="secondary">{nodes.length}</Badge>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Edges:</span>
                <Badge variant="secondary">{edges.length}</Badge>
              </div>
            </div>

            {/* Delete Mode Toggle */}
            <Button 
              onClick={onToggleDeleteMode} 
              variant={isDeleteMode ? "destructive" : "outline"} 
              className="w-full"
            >
              <Trash2 className="h-4 w-4 mr-2" />
              {isDeleteMode ? "Exit Delete Mode" : "Delete Mode"}
            </Button>

            <div className="flex gap-2">
              <Button onClick={onResetGraph} variant="outline" className="flex-1">
                <RotateCcw className="h-4 w-4 mr-2" />
                Reset
              </Button>
              <Button onClick={() => setShowRandomModal(true)} variant="outline" className="flex-1">
                <Shuffle className="h-4 w-4 mr-2" />
                Random
              </Button>
            </div>

            {/* Undo/Redo */}
            <div className="flex gap-2">
              <Button onClick={onUndo} disabled={!canUndo} variant="outline" className="flex-1">
                <Undo className="h-4 w-4 mr-2" />
                Undo
              </Button>
              <Button onClick={onRedo} disabled={!canRedo} variant="outline" className="flex-1">
                <Redo className="h-4 w-4 mr-2" />
                Redo
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Strand Generation */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Strand Generation</CardTitle>
          </CardHeader>
          <CardContent>
            <Button 
              onClick={onGenerateStrands} 
              disabled={isGenerating || nodes.length === 0}
              className="w-full"
            >
              {isGenerating ? "Generating..." : "Generate DNA Strands"}
            </Button>
          </CardContent>
        </Card>

        {/* Reaction Engine */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Reaction Engine</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Filter Type</Label>
              <Select value={filterType} onValueChange={onFilterTypeChange}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No Filter</SelectItem>
                  <SelectItem value="and">AND (include all)</SelectItem>
                  <SelectItem value="or">OR (include any)</SelectItem>
                  <SelectItem value="not">NOT (exclude)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {selectedNodes.size > 0 && (
              <div className="space-y-2">
                <Label>Selected Nodes:</Label>
                <div className="flex flex-wrap gap-1">
                  {Array.from(selectedNodes).map(nodeId => {
                    const node = nodes.find(n => n.id === nodeId);
                    return (
                      <Badge key={nodeId} variant="outline">
                        {node?.label || nodeId}
                      </Badge>
                    );
                  })}
                </div>
              </div>
            )}

            <Button 
              onClick={handleApplyFilter} 
              disabled={filterType === 'none' || selectedNodes.size === 0}
              className="w-full"
            >
              Apply Filter
            </Button>
          </CardContent>
        </Card>

        <Separator />

        {/* Scheduler */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Scheduler</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Algorithm</Label>
              <Select value={schedulerType} onValueChange={onSchedulerTypeChange}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="fcfs">FCFS (First Come First Serve)</SelectItem>
                  <SelectItem value="priority">Priority (Shortest Path)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex gap-2">
              <Button 
                onClick={isRunning ? onPauseScheduler : onStartScheduler}
                className="flex-1"
                disabled={!isRunning && nodes.length === 0}
              >
                {isRunning ? (
                  <>
                    <Pause className="h-4 w-4 mr-2" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4 mr-2" />
                    Start
                  </>
                )}
              </Button>
              <Button onClick={onResetScheduler} variant="outline">
                <RotateCcw className="h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Database (in-browser SQLite) */}
        <DatabasePanel
          nodes={nodes}
          edges={edges}
          strands={strands}
          onLoad={onLoadFromDB}
        />
      </div>

      <RandomGraphModal
        isOpen={showRandomModal}
        onClose={() => setShowRandomModal(false)}
        onGenerate={handleGenerateRandomGraph}
      />
    </div>
  );
};
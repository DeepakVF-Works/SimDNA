import { useState, useCallback } from "react";
import { GraphCanvas } from "./GraphCanvas";
import { Sidebar } from "./Sidebar";
import { LogPanel } from "./LogPanel";
import { StrandPanel } from "./StrandPanel";
import { QueuePanel } from "./QueuePanel";
import { useGraphLogic } from "@/hooks/useGraphLogic";
import { useSimulation } from "@/hooks/useSimulation";

export const DNASimulator = () => {
  const [selectedNodes, setSelectedNodes] = useState<Set<string>>(new Set());
  
  const { 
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
    canUndo,
    canRedo,
    loadGraphState
  } = useGraphLogic();

  const {
    strands,
    filteredStrands,
    isGenerating,
    hasHamiltonianPaths,
    generateStrands,
    filterType,
    setFilterType,
    applyFilter,
    queue,
    currentStrand,
    completedStrands,
    isRunning,
    logs,
    startScheduler,
    pauseScheduler,
    resetScheduler,
    schedulerType,
    setSchedulerType
  } = useSimulation(nodes, edges);

  // Ignore selections that point at nodes no longer in the graph
  const liveSelection = new Set(nodes.filter(n => selectedNodes.has(n.id)).map(n => n.id));

  const handleNodeSelect = useCallback((nodeId: string) => {
    setSelectedNodes(prev => {
      const newSet = new Set(prev);
      if (newSet.has(nodeId)) {
        newSet.delete(nodeId);
      } else {
        newSet.add(nodeId);
      }
      return newSet;
    });
  }, []);

  return (
    <div className="flex h-screen bg-background">
      {/* Sidebar */}
      <Sidebar
        nodes={nodes}
        edges={edges}
        selectedNodes={liveSelection}
        onAddNode={addNode}
        onRemoveNode={removeNode}
        onAddEdge={addEdge}
        onRemoveEdge={removeEdge}
        onResetGraph={resetGraph}
        onGenerateStrands={generateStrands}
        onApplyFilter={applyFilter}
        onStartScheduler={startScheduler}
        onPauseScheduler={pauseScheduler}
        onResetScheduler={resetScheduler}
        isGenerating={isGenerating}
        isRunning={isRunning}
        filterType={filterType}
        onFilterTypeChange={setFilterType}
        schedulerType={schedulerType}
        onSchedulerTypeChange={setSchedulerType}
        isDeleteMode={isDeleteMode}
        onToggleDeleteMode={() => setIsDeleteMode(!isDeleteMode)}
        onGenerateRandomGraph={generateRandomGraph}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={undo}
        onRedo={redo}
        strands={strands}
        onLoadFromDB={loadGraphState}
      />

      {/* Main Content */}
      <div className="flex-1 flex flex-col">
        {/* Graph Canvas */}
        <div className="flex-1 relative">
          <GraphCanvas
            nodes={nodes}
            edges={edges}
            selectedNodes={liveSelection}
            onNodeSelect={handleNodeSelect}
            onUpdateNodePosition={updateNodePosition}
            currentStrand={currentStrand?.nodes}
            processingStrands={isRunning && currentStrand ? [currentStrand.nodes] : []}
            isDeleteMode={isDeleteMode}
            onDeleteNode={deleteNode}
            onDeleteEdge={deleteEdge}
            hoveredItem={hoveredItem}
            onHoverItem={setHoveredItem}
          />
        </div>

        {/* Bottom Panels */}
        <div className="h-64 border-t border-border flex">
          <div className="flex-1 grid grid-cols-3 gap-4 p-4">
            <StrandPanel 
              strands={strands} 
              filteredStrands={filteredStrands}
              isGenerating={isGenerating}
              hasHamiltonianPaths={hasHamiltonianPaths}
            />
            <QueuePanel 
              queue={queue}
              currentStrand={currentStrand}
              completedStrands={completedStrands}
              isRunning={isRunning}
            />
            <LogPanel logs={logs} />
          </div>
        </div>
      </div>
    </div>
  );
};
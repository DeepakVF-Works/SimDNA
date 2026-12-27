import { useRef, useCallback, useState } from "react";
import { GraphNode, GraphEdge } from "@/types/graph";

interface GraphCanvasProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  selectedNodes: Set<string>;
  onNodeSelect: (nodeId: string) => void;
  onUpdateNodePosition: (nodeId: string, x: number, y: number) => void;
  currentStrand?: string[];
  processingStrands: string[][];
  isDeleteMode: boolean;
  onDeleteNode: (nodeId: string) => void;
  onDeleteEdge: (from: string, to: string) => void;
  hoveredItem: {type: 'node' | 'edge', id: string} | null;
  onHoverItem: (item: {type: 'node' | 'edge', id: string} | null) => void;
}

export const GraphCanvas = ({
  nodes,
  edges,
  selectedNodes,
  onNodeSelect,
  onUpdateNodePosition,
  currentStrand,
  processingStrands = [],
  isDeleteMode,
  onDeleteNode,
  onDeleteEdge,
  hoveredItem,
  onHoverItem
}: GraphCanvasProps) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [draggedNode, setDraggedNode] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });

  const handleMouseDown = useCallback((e: React.MouseEvent, nodeId: string) => {
    if (e.button !== 0) return; // Only left click
    
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;

    const node = nodes.find(n => n.id === nodeId);
    if (!node) return;

    setDraggedNode(nodeId);
    setDragOffset({
      x: e.clientX - rect.left - node.x,
      y: e.clientY - rect.top - node.y
    });
    
    e.preventDefault();
  }, [nodes]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!draggedNode || !svgRef.current) return;

    const rect = svgRef.current.getBoundingClientRect();
    const newX = Math.max(30, Math.min(rect.width - 30, e.clientX - rect.left - dragOffset.x));
    const newY = Math.max(30, Math.min(rect.height - 30, e.clientY - rect.top - dragOffset.y));

    onUpdateNodePosition(draggedNode, newX, newY);
  }, [draggedNode, dragOffset, onUpdateNodePosition]);

  const handleMouseUp = useCallback(() => {
    setDraggedNode(null);
  }, []);

  const handleNodeClick = useCallback((e: React.MouseEvent, nodeId: string) => {
    if (draggedNode) return; // Don't select if we were dragging
    
    if (isDeleteMode) {
      onDeleteNode(nodeId);
    } else {
      onNodeSelect(nodeId);
    }
  }, [draggedNode, isDeleteMode, onDeleteNode, onNodeSelect]);

  const handleEdgeClick = useCallback((e: React.MouseEvent, edge: GraphEdge) => {
    if (isDeleteMode) {
      e.stopPropagation();
      onDeleteEdge(edge.from, edge.to);
    }
  }, [isDeleteMode, onDeleteEdge]);

  const isNodeInCurrentStrand = useCallback((nodeId: string) => {
    if (!currentStrand) return false;
    return currentStrand.includes(nodeId);
  }, [currentStrand]);

  const isEdgeInCurrentStrand = useCallback((edge: GraphEdge) => {
    if (!currentStrand) return false;
    const strandNodes = currentStrand;
    for (let i = 0; i < strandNodes.length - 1; i++) {
      if ((strandNodes[i] === edge.from && strandNodes[i + 1] === edge.to) ||
          (strandNodes[i] === edge.to && strandNodes[i + 1] === edge.from)) {
        return true;
      }
    }
    return false;
  }, [currentStrand]);

  return (
    <div className="w-full h-full bg-gradient-strand relative overflow-hidden">
      <div className="absolute top-4 left-4 bg-card/90 backdrop-blur-sm rounded-lg p-3 shadow-dna">
        <h2 className="text-lg font-semibold text-foreground mb-1">DNA Strand Graph</h2>
        <p className="text-sm text-muted-foreground">
          {isDeleteMode 
            ? "🗑 Delete Mode • Click nodes/edges to delete • Press ESC to exit"
            : "Drag nodes to reposition • Click to select • Blue highlight shows active strand"
          }
        </p>
      </div>

      {isDeleteMode && (
        <div className="absolute top-4 right-4 bg-destructive/90 backdrop-blur-sm rounded-lg px-3 py-2 shadow-dna">
          <span className="text-sm font-medium text-destructive-foreground">🗑 Delete Mode</span>
        </div>
      )}

      <svg
        ref={svgRef}
        className="w-full h-full cursor-move"
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        {/* Grid pattern */}
        <defs>
          <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke="hsl(var(--border))" strokeWidth="0.5" opacity="0.3"/>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#grid)" />

        {/* Edges */}
        {edges.map((edge, index) => {
          const fromNode = nodes.find(n => n.id === edge.from);
          const toNode = nodes.find(n => n.id === edge.to);
          
          if (!fromNode || !toNode) return null;

          const isActive = isEdgeInCurrentStrand(edge);
          const edgeId = `${edge.from}-${edge.to}`;
          const isHovered = hoveredItem?.type === 'edge' && hoveredItem.id === edgeId;
          const shouldHighlight = isDeleteMode && isHovered;
          
          return (
            <g key={`edge-${index}`}>
              <line
                x1={fromNode.x}
                y1={fromNode.y}
                x2={toNode.x}
                y2={toNode.y}
                stroke={shouldHighlight ? "hsl(var(--destructive))" : isActive ? "hsl(var(--primary))" : "hsl(var(--muted-foreground))"}
                strokeWidth={shouldHighlight ? "4" : isActive ? "3" : "2"}
                strokeDasharray={isActive ? "5,5" : "none"}
                className={`${isActive ? "animate-strand-flow" : ""} ${isDeleteMode ? "cursor-pointer" : ""}`}
                opacity={shouldHighlight ? "0.8" : isActive ? "1" : "0.6"}
                onClick={(e) => handleEdgeClick(e, edge)}
                onMouseEnter={() => isDeleteMode && onHoverItem({type: 'edge', id: edgeId})}
                onMouseLeave={() => isDeleteMode && onHoverItem(null)}
              />
              
              {/* Arrow marker for direction */}
              <polygon
                points={`${toNode.x - 5},${toNode.y - 3} ${toNode.x - 5},${toNode.y + 3} ${toNode.x},${toNode.y}`}
                fill={shouldHighlight ? "hsl(var(--destructive))" : isActive ? "hsl(var(--primary))" : "hsl(var(--muted-foreground))"}
                opacity={shouldHighlight ? "0.8" : isActive ? "1" : "0.6"}
              />
            </g>
          );
        })}

        {/* Nodes */}
        {nodes.map((node) => {
          const isSelected = selectedNodes.has(node.id);
          const isInCurrentStrand = isNodeInCurrentStrand(node.id);
          const isProcessing = processingStrands.some(strand => strand?.includes(node.id));
          const isHovered = hoveredItem?.type === 'node' && hoveredItem.id === node.id;
          const shouldHighlight = isDeleteMode && isHovered;
          
          return (
            <g key={node.id}>
              {/* Node shadow/glow effect */}
              <circle
                cx={node.x}
                cy={node.y}
                r="25"
                fill={shouldHighlight ? "hsl(var(--destructive))" : "hsl(var(--primary))"}
                opacity="0.1"
                className={isProcessing ? "animate-node-processing" : ""}
              />
              
              {/* Main node */}
              <circle
                cx={node.x}
                cy={node.y}
                r="20"
                fill={shouldHighlight ? "hsl(var(--destructive))" : isInCurrentStrand ? "hsl(var(--primary))" : isSelected ? "hsl(var(--accent))" : "hsl(var(--secondary))"}
                stroke={shouldHighlight ? "hsl(var(--destructive))" : isSelected ? "hsl(var(--accent))" : "hsl(var(--border))"}
                strokeWidth={shouldHighlight ? "4" : isSelected ? "3" : "2"}
                className={`cursor-pointer transition-all duration-200 hover:r-[22] shadow-node ${isInCurrentStrand ? "animate-dna-pulse" : ""}`}
                onMouseDown={(e) => !isDeleteMode && handleMouseDown(e, node.id)}
                onClick={(e) => handleNodeClick(e, node.id)}
                onMouseEnter={() => isDeleteMode && onHoverItem({type: 'node', id: node.id})}
                onMouseLeave={() => isDeleteMode && onHoverItem(null)}
              />
              
              {/* Node label */}
              <text
                x={node.x}
                y={node.y + 5}
                textAnchor="middle"
                className="text-sm font-semibold fill-white pointer-events-none select-none"
              >
                {node.label}
              </text>

              {/* Delete icon when in delete mode and hovered */}
              {shouldHighlight && (
                <circle
                  cx={node.x + 15}
                  cy={node.y - 15}
                  r="8"
                  fill="hsl(var(--destructive))"
                  className="pointer-events-none"
                />
              )}
              {shouldHighlight && (
                <text
                  x={node.x + 15}
                  y={node.y - 11}
                  textAnchor="middle"
                  className="text-xs font-bold fill-destructive-foreground pointer-events-none select-none"
                >
                  ×
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};
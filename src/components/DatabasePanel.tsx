// ============= Database panel (sidebar card) =============
// UI for saving/loading the graph to in-browser SQLite, plus
// exporting/importing a .sqlite file you can open in DB Browser for SQLite.

import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Database, Download, Upload, Save, FolderOpen } from "lucide-react";
import { GraphNode, GraphEdge, DNAStrand } from "@/types/graph";
import {
  saveGraph,
  loadGraph,
  exportSqliteFile,
  importSqliteFile,
} from "@/lib/database";
import { useToast } from "@/hooks/use-toast";

interface DatabasePanelProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  strands: DNAStrand[];
  onLoad: (nodes: GraphNode[], edges: GraphEdge[]) => void;
}

export const DatabasePanel = ({ nodes, edges, strands, onLoad }: DatabasePanelProps) => {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSave = async () => {
    try {
      await saveGraph(nodes, edges, strands);
      toast({ title: "Saved", description: `Stored ${nodes.length} nodes, ${edges.length} edges, ${strands.length} strands in SQLite.` });
    } catch (e) {
      toast({ title: "Save failed", description: String(e), variant: "destructive" });
    }
  };

  const handleLoad = async () => {
    try {
      const g = await loadGraph();
      if (g.nodes.length === 0) {
        toast({ title: "Database empty", description: "Save something first." });
        return;
      }
      onLoad(g.nodes, g.edges);
      toast({ title: "Loaded", description: `Restored ${g.nodes.length} nodes, ${g.edges.length} edges.` });
    } catch (e) {
      toast({ title: "Load failed", description: String(e), variant: "destructive" });
    }
  };

  const handleExport = async () => {
    try {
      await exportSqliteFile("simdna.sqlite");
      toast({ title: "Exported", description: "Open simdna.sqlite in DB Browser for SQLite." });
    } catch (e) {
      toast({ title: "Export failed", description: String(e), variant: "destructive" });
    }
  };

  const handleImport = async (file: File) => {
    try {
      await importSqliteFile(file);
      const g = await loadGraph();
      onLoad(g.nodes, g.edges);
      toast({ title: "Imported", description: `Loaded ${g.nodes.length} nodes from file.` });
    } catch (e) {
      toast({ title: "Import failed", description: String(e), variant: "destructive" });
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg flex items-center gap-2">
          <Database className="h-4 w-4" /> Database (SQLite)
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="flex gap-2">
          <Button onClick={handleSave} variant="outline" className="flex-1">
            <Save className="h-4 w-4 mr-2" /> Save
          </Button>
          <Button onClick={handleLoad} variant="outline" className="flex-1">
            <FolderOpen className="h-4 w-4 mr-2" /> Load
          </Button>
        </div>
        <div className="flex gap-2">
          <Button onClick={handleExport} variant="outline" className="flex-1">
            <Download className="h-4 w-4 mr-2" /> Export .sqlite
          </Button>
          <Button onClick={() => fileInputRef.current?.click()} variant="outline" className="flex-1">
            <Upload className="h-4 w-4 mr-2" /> Import
          </Button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept=".sqlite,.db,.sqlite3,application/x-sqlite3"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleImport(f);
            e.target.value = "";
          }}
        />
        <p className="text-xs text-muted-foreground pt-1">
          Data is saved in your browser. Use Export to download a real <code>.sqlite</code> file
          you can open in DB Browser for SQLite.
        </p>
      </CardContent>
    </Card>
  );
};

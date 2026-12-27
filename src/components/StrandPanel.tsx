import { ScrollArea } from "@/components/ui/scroll-area";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DNAStrand } from "@/types/graph";
import { Separator } from "@/components/ui/separator";
import { Loader2 } from "lucide-react";

interface StrandPanelProps {
  strands: DNAStrand[];
  filteredStrands: DNAStrand[];
  isGenerating: boolean;
  hasHamiltonianPaths: boolean;
}

export const StrandPanel = ({ strands, filteredStrands, isGenerating, hasHamiltonianPaths }: StrandPanelProps) => {
  return (
    <Card className="h-full">
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          DNA Strands
          {isGenerating ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Badge variant="outline">{strands.length}</Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0 h-[calc(100%-4rem)]">
        <ScrollArea className="h-full px-6 pb-6">
          {isGenerating ? (
            <div className="flex items-center justify-center h-32">
              <div className="text-center">
                <Loader2 className="h-8 w-8 animate-spin mx-auto mb-2 text-primary" />
                <p className="text-sm text-muted-foreground">Generating Hamiltonian paths...</p>
              </div>
            </div>
          ) : strands.length === 0 ? (
            !hasHamiltonianPaths ? (
              <div className="flex items-center justify-center h-32 text-muted-foreground">
                <div className="text-center">
                  <div className="h-8 w-8 mx-auto mb-2 rounded-full bg-destructive/20"></div>
                  <p className="text-sm">No Hamiltonian paths for this graph</p>
                  <p className="text-xs">Try adding more edges or changing the graph structure</p>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center h-32 text-muted-foreground">
                <div className="text-center">
                  <div className="h-8 w-8 mx-auto mb-2 rounded-full bg-gradient-dna opacity-20"></div>
                  <p className="text-sm">No strands generated yet</p>
                  <p className="text-xs">Click "Generate DNA Strands" to start</p>
                </div>
              </div>
            )
          ) : (
            <div className="space-y-3">
              {/* All Strands Section */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-sm font-medium text-foreground">All Strands</h4>
                  <Badge variant="secondary">{strands.length}</Badge>
                </div>
                <div className="space-y-1">
                  {strands.slice(0, 5).map((strand, index) => (
                    <div
                      key={strand.id}
                      className="flex items-center justify-between p-2 rounded bg-gradient-strand border border-border/30"
                    >
                      <span className="text-sm font-mono text-foreground">
                        {strand.path}
                      </span>
                      <Badge variant="outline" className="text-xs">
                        L{strand.weight}
                      </Badge>
                    </div>
                  ))}
                  {strands.length > 5 && (
                    <div className="text-xs text-muted-foreground text-center py-1">
                      ... and {strands.length - 5} more
                    </div>
                  )}
                </div>
              </div>

              {filteredStrands.length < strands.length && (
                <>
                  <Separator />
                  
                  {/* Filtered Strands Section */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="text-sm font-medium text-foreground">Filtered Strands</h4>
                      <Badge variant="default">{filteredStrands.length}</Badge>
                    </div>
                    {filteredStrands.length === 0 ? (
                      <div className="text-center py-4">
                        <p className="text-xs text-muted-foreground">
                          No strands match the current filter
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {filteredStrands.slice(0, 5).map((strand, index) => (
                          <div
                            key={strand.id}
                            className="flex items-center justify-between p-2 rounded bg-primary/10 border border-primary/20"
                          >
                            <span className="text-sm font-mono text-foreground">
                              {strand.path}
                            </span>
                            <Badge variant="default" className="text-xs">
                              L{strand.weight}
                            </Badge>
                          </div>
                        ))}
                        {filteredStrands.length > 5 && (
                          <div className="text-xs text-muted-foreground text-center py-1">
                            ... and {filteredStrands.length - 5} more
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  );
};
import { ScrollArea } from "@/components/ui/scroll-area";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { DNAStrand } from "@/types/graph";
import { Clock, Play, CheckCircle } from "lucide-react";

interface QueuePanelProps {
  queue: DNAStrand[];
  currentStrand?: DNAStrand;
  completedStrands: DNAStrand[];
  isRunning: boolean;
}

export const QueuePanel = ({ 
  queue, 
  currentStrand, 
  completedStrands, 
  isRunning 
}: QueuePanelProps) => {
  const totalStrands = queue.length + (currentStrand ? 1 : 0) + completedStrands.length;
  const processedCount = completedStrands.length + (currentStrand ? 1 : 0);
  const progress = totalStrands > 0 ? (processedCount / totalStrands) * 100 : 0;

  const getStatusIcon = (status: DNAStrand['status']) => {
    switch (status) {
      case 'running':
        return <Play className="h-3 w-3 text-primary animate-pulse" />;
      case 'completed':
        return <CheckCircle className="h-3 w-3 text-secondary" />;
      default:
        return <Clock className="h-3 w-3 text-muted-foreground" />;
    }
  };

  const getStatusBadge = (status: DNAStrand['status']) => {
    switch (status) {
      case 'running':
        return <Badge className="text-xs bg-primary">Running</Badge>;
      case 'completed':
        return <Badge className="text-xs bg-secondary">Done</Badge>;
      default:
        return <Badge variant="outline" className="text-xs">Queued</Badge>;
    }
  };

  return (
    <Card className="h-full">
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center justify-between">
          <span>Scheduler Queue</span>
          <div className="flex items-center gap-2">
            {isRunning && (
              <div className="flex items-center gap-1">
                <div className="h-2 w-2 bg-primary rounded-full animate-pulse"></div>
                <span className="text-xs text-muted-foreground">Running</span>
              </div>
            )}
            <Badge variant="outline">{totalStrands}</Badge>
          </div>
        </CardTitle>
        {totalStrands > 0 && (
          <div className="space-y-1">
            <Progress value={progress} className="h-2" />
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>{completedStrands.length} completed</span>
              <span>{queue.length} queued</span>
            </div>
          </div>
        )}
      </CardHeader>
      <CardContent className="p-0 h-[calc(100%-5rem)]">
        <ScrollArea className="h-full px-6 pb-6">
          {totalStrands === 0 ? (
            <div className="flex items-center justify-center h-32 text-muted-foreground">
              <div className="text-center">
                <Clock className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm">No strands in queue</p>
                <p className="text-xs">Generate and filter strands first</p>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {/* Currently Running */}
              {currentStrand && (
                <div className="p-3 rounded-lg bg-primary/10 border border-primary/20">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-medium text-primary">Currently Processing</span>
                    {getStatusBadge('running')}
                  </div>
                  <div className="flex items-center gap-2">
                    {getStatusIcon('running')}
                    <span className="text-sm font-mono text-foreground">
                      {currentStrand.path}
                    </span>
                    <Badge variant="outline" className="text-xs ml-auto">
                      L{currentStrand.weight}
                    </Badge>
                  </div>
                </div>
              )}

              {/* Queue */}
              {queue.length > 0 && (
                <div className="space-y-1">
                  <h4 className="text-xs font-medium text-muted-foreground px-1">
                    Queue ({queue.length})
                  </h4>
                  {queue.slice(0, 8).map((strand, index) => (
                    <div
                      key={strand.id}
                      className="flex items-center gap-2 p-2 rounded bg-gradient-strand border border-border/30 hover:bg-muted/50 transition-colors"
                    >
                      <span className="text-xs text-muted-foreground w-6">
                        #{index + 1}
                      </span>
                      {getStatusIcon(strand.status)}
                      <span className="text-sm font-mono text-foreground flex-1">
                        {strand.path}
                      </span>
                      <Badge variant="outline" className="text-xs">
                        L{strand.weight}
                      </Badge>
                    </div>
                  ))}
                  {queue.length > 8 && (
                    <div className="text-xs text-muted-foreground text-center py-1">
                      ... and {queue.length - 8} more in queue
                    </div>
                  )}
                </div>
              )}

              {/* Completed (show last few) */}
              {completedStrands.length > 0 && (
                <div className="space-y-1 pt-2 border-t border-border">
                  <h4 className="text-xs font-medium text-muted-foreground px-1">
                    Recently Completed ({completedStrands.length})
                  </h4>
                  {completedStrands.slice(-3).reverse().map((strand) => (
                    <div
                      key={strand.id}
                      className="flex items-center gap-2 p-2 rounded bg-secondary/10 border border-secondary/20"
                    >
                      {getStatusIcon('completed')}
                      <span className="text-sm font-mono text-foreground flex-1">
                        {strand.path}
                      </span>
                      <Badge variant="outline" className="text-xs">
                        L{strand.weight}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  );
};
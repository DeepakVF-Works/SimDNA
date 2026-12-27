import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { RandomGraphConfig } from "@/types/graph";

interface RandomGraphModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGenerate: (config: RandomGraphConfig) => void;
}

export const RandomGraphModal = ({ isOpen, onClose, onGenerate }: RandomGraphModalProps) => {
  const [nodeCount, setNodeCount] = useState(5);
  const [edgeProbability, setEdgeProbability] = useState(0.4);

  const handleGenerate = () => {
    onGenerate({ nodeCount, edgeProbability });
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Generate Random Graph</DialogTitle>
        </DialogHeader>
        
        <div className="space-y-6 py-4">
          <div className="space-y-2">
            <Label htmlFor="node-count">Node Count: {nodeCount}</Label>
            <Slider
              id="node-count"
              value={[nodeCount]}
              onValueChange={(value) => setNodeCount(value[0])}
              min={3}
              max={10}
              step={1}
              className="w-full"
            />
            <div className="flex justify-between text-sm text-muted-foreground">
              <span>3</span>
              <span>10</span>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="edge-probability">
              Edge Probability: {(edgeProbability * 100).toFixed(0)}%
            </Label>
            <Slider
              id="edge-probability"
              value={[edgeProbability]}
              onValueChange={(value) => setEdgeProbability(value[0])}
              min={0.2}
              max={0.8}
              step={0.1}
              className="w-full"
            />
            <div className="flex justify-between text-sm text-muted-foreground">
              <span>20%</span>
              <span>80%</span>
            </div>
          </div>
        </div>

        <div className="flex gap-2 justify-end">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleGenerate}>
            Generate
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
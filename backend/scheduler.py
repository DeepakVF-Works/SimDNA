"""OS-style process and memory simulation for DNA strands."""
import threading
import time


class MemoryPool:
    """First-fit allocator standing in for the RAM that holds strands (2 bits per base)."""

    def __init__(self, size=1 << 20):
        self.size, self.blocks, self.peak = size, {}, 0

    @property
    def used(self):
        return sum(length for _, length in self.blocks.values())

    def allocate(self, key, length):
        address = 0
        for start, size in sorted(self.blocks.values()):
            if start - address >= length:
                break
            address = start + size
        if address + length > self.size:
            raise MemoryError("simulated strand memory is full")
        self.blocks[key] = (address, length)
        self.peak = max(self.peak, self.used)
        return address

    def free(self, key):
        return self.blocks.pop(key, (0, 0))[1]


class Scheduler:
    """Runs one strand at a time. Progress is worked out from the clock, so no threads."""

    BURST = 2.0  # seconds per strand, as in the original UI

    def __init__(self, clock=time.monotonic):
        self.clock, self.lock = clock, threading.RLock()
        self.algorithm, self.logs, self._log_id = "fcfs", [], 0
        self.react = None  # optional: strand -> kinetics result
        self.load([], announce=False)

    # ---- logging ----
    def log(self, kind, message):
        self._log_id += 1
        self.logs.append({"id": f"log-{self._log_id}", "timestamp": int(time.time() * 1000),
                          "type": kind, "message": message})
        del self.logs[:-300]

    # ---- queue ----
    def _sort(self, strands):
        if self.algorithm == "priority":
            # Shortest first; equal lengths are ordered by stability (lowest energy).
            return sorted(strands, key=lambda s: (s["weight"], s["energy"], self.arrival[s["id"]]))
        return sorted(strands, key=lambda s: self.arrival[s["id"]])

    def _announce_order(self):
        if self.queue:
            order = "by shortest path, then stability" if self.algorithm == "priority" else "in FCFS order"
            self.log("info", f"Loaded {len(self.queue)} strands {order}")

    def load(self, strands, announce=True):
        self.source = list(strands)
        self.arrival = {s["id"]: i for i, s in enumerate(self.source)}
        self.memory = MemoryPool()
        for s in self.source:
            self.memory.allocate(s["id"], max(1, len(s["sequence"]) // 4))
        self.queue, self.done = self._sort(self.source), []
        self.current, self.running = None, False
        self.elapsed, self.last, self.waits = 0.0, None, []
        self.simulated = 0.0
        if announce:
            self._announce_order()

    def set_algorithm(self, algorithm):
        if algorithm not in ("fcfs", "priority"):
            raise ValueError("algorithm must be fcfs or priority")
        self.advance()
        if algorithm != self.algorithm:
            self.algorithm = algorithm
            self.queue = self._sort(self.queue)
            self._announce_order()

    def _dispatch(self):
        self.current, self.elapsed = self.queue.pop(0), 0.0
        self.waits.append(self.simulated)
        self.log("info", f"Processing strand: {self.current['path']} "
                         f"(weight: {self.current['weight']}, energy: {self.current['energy']} kcal/mol)")

    def _yield(self, strand):
        if not self.react:
            return ""
        r = self.react(strand)
        speed = "" if r["meanTime"] is None else f", mean assembly {r['meanTime']:.1f}s simulated"
        return f" ({r['assembled']}/{r['copies']} copies bound{speed})"

    def advance(self):
        """Bring the simulation up to the present moment."""
        if not self.running:
            return
        now = self.clock()
        budget, self.last = now - self.last, now
        while self.running:
            step = min(budget, self.BURST - self.elapsed)
            self.elapsed += step
            self.simulated += step
            budget -= step
            if self.elapsed < self.BURST - 1e-9:
                break
            finished, self.current = self.current, None
            self.memory.free(finished["id"])
            self.done.append(finished)
            self.log("success", f"Completed strand: {finished['path']}{self._yield(finished)}")
            if self.queue:
                self._dispatch()
            else:
                self.running = False
                mean = sum(self.waits) / len(self.waits)
                self.log("success", "All strands processed successfully")
                self.log("info", f"Average waiting time {mean:.1f}s, turnaround {mean + self.BURST:.1f}s; "
                                 f"strand memory released (peak {self.memory.peak} bytes)")

    def start(self):
        self.advance()
        if self.running:
            return
        if not self.source:
            self.log("warning", "No strands to process. Generate and filter strands first.")
            return
        if not self.queue and not self.current:
            self.load(self.source)  # a finished queue starts again from the beginning
        self.running, self.last = True, self.clock()
        self.log("info", f"Started {self.algorithm.upper()} scheduler")
        if not self.current:
            self._dispatch()

    def pause(self):
        self.advance()
        if self.running:
            self.running = False
            self.log("warning", "Scheduler paused")

    def reset(self):
        self.logs = []
        self.load(self.source, announce=False)
        self.log("info", "Scheduler reset")

    def state(self):
        self.advance()
        return {
            "queue": [s["id"] for s in self.queue],
            "current": self.current["id"] if self.current else None,
            "completed": [s["id"] for s in self.done],
            "isRunning": self.running, "algorithm": self.algorithm, "logs": list(self.logs),
            "memory": {"used": self.memory.used, "peak": self.memory.peak, "size": self.memory.size},
        }

import { createHistogram, monitorEventLoopDelay, performance } from "node:perf_hooks";

const tick = createHistogram();
const eventLoop = monitorEventLoopDelay({ resolution: 10 });
eventLoop.enable();

export function recordArenaTick(start: number) {
  tick.record(Math.max(1, Math.round((performance.now() - start) * 1e6)));
}

export function arenaTelemetry() {
  return {
    cpu: process.cpuUsage(), rss: process.memoryUsage.rss(),
    tickCount: tick.count, tickP95Ms: tick.percentile(95) / 1e6, tickMaxMs: tick.max / 1e6,
    eventLoopP95Ms: eventLoop.percentile(95) / 1e6,
  };
}

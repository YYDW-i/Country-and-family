import { performance } from "node:perf_hooks";
import { createTraining } from "../src/systems/training";
import { step } from "../src/core/engine";
import { observe } from "../src/systems/intelligence";

// Fixed formations on open ground. Includes pursuit, collisions and close combat.
function sample() {
  const w = createTraining("linchuan", "annihilate", 256);
  w.phase = "battle";
  w.map.cells.fill("plain");
  const templates = w.armies;
  w.armies = Array.from({ length: 96 }, (_, i) => {
    const enemy = i >= 48;
    const a = structuredClone(templates[(enemy ? 6 : 0) + (i % 6)]);
    a.id = "bench-" + i;
    a.cohorts.forEach((c, j) => (c.id = a.id + "-" + j));
    a.position = {
      x: 100 + (enemy ? 1 : -1) * (1 + (i % 3) * 5),
      y: 60 + Math.floor((i % 48) / 3) * 5,
    };
    return a;
  });
  const start = performance.now();
  for (let i = 0; i < 100; i++) step(w);
  const simulated = performance.now();
  for (let i = 0; i < 100; i++) observe(w, "sheng");
  return {
    ticks: Math.round(simulated - start),
    snapshots: Math.round(performance.now() - simulated),
  };
}
sample();
for (let i = 0; i < 3; i++) console.log(sample());

import type { World } from "./types";
import { clamp, strength } from "./world";
import units from "../../data/units.json";
import { distance, terrainAt, terrainSpeed } from "../systems/map";
import { resolveCombat } from "../systems/combat";
import { updateLogistics } from "../systems/logistics";
import { updateIntelligence } from "../systems/intelligence";
import { updateAI } from "../systems/ai";
import { checkVictory } from "../systems/campaign";
export function step(w: World) {
  if (w.phase !== "battle" || w.result) return;
  w.tick++;
  for (const a of w.armies) {
    if (!strength(a)) continue;
    const order = a.orders[0];
    if (!order) continue;
    order.state = "active";
    if (a.status !== "fighting" && a.status !== "routed")
      a.status =
        order.kind === "rest"
          ? "resting"
          : order.kind === "defend"
            ? "defending"
            : order.kind === "retreat"
              ? "retreating"
              : "marching";
    if (order.path.length && a.status !== "fighting") {
      let remaining =
        (units[a.cohorts[0].troopType].mobility / 900) *
        terrainSpeed[terrainAt(w.map, a.position)] *
        (0.5 + a.stamina * 0.005) *
        (a.status === "retreating" ? 0.7 : 1);
      while (remaining > 0 && order.path.length) {
        const p = order.path[0],
          d = distance(a.position, p);
        a.facing = Math.atan2(p.y - a.position.y, p.x - a.position.x);
        if (d <= remaining) {
          a.position = { ...p };
          order.path.shift();
          remaining -= d;
        } else {
          a.position.x += ((p.x - a.position.x) / d) * remaining;
          a.position.y += ((p.y - a.position.y) / d) * remaining;
          remaining = 0;
        }
      }
      a.stamina = clamp(a.stamina - 0.002);
    }
    if (
      !order.path.length &&
      ["move", "attack", "retreat"].includes(order.kind)
    ) {
      a.orders.shift();
      const next = a.orders[0];
      a.status = next
        ? next.kind === "rest"
          ? "resting"
          : next.kind === "defend"
            ? "defending"
            : next.kind === "retreat"
              ? "retreating"
              : "marching"
        : "idle";
      if (next) next.state = "active";
    }
  }
  resolveCombat(w);
  updateLogistics(w);
  if (w.tick % 10 === 0) updateIntelligence(w);
  if (
    w.tick %
      (w.difficulty === "easy" ? 240 : w.difficulty === "hard" ? 60 : 120) ===
    0
  )
    updateAI(w);
  checkVictory(w);
  w.events = w.events.slice(-100);
}
export function advance(
  w: World,
  realSeconds: number,
  speed: number,
  paused: boolean,
) {
  if (paused || w.phase !== "battle" || w.result) return;
  w.accumulator += Math.max(0, realSeconds) * speed;
  while (w.accumulator >= 0.1 - 1e-9) {
    w.accumulator = Math.max(0, w.accumulator - 0.1);
    step(w);
  }
  w.accumulator = Math.round(w.accumulator * 1e9) / 1e9;
}

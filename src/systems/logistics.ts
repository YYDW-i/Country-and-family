import type { World } from "../core/types";
import { clamp, strength } from "../core/world";
import { controlGrid, reachable } from "./territory";
import { distance } from "./map";
import { inflictLosses } from "./combat";
import balance from "../../data/balance.json";
import { updateRally } from "./rally";
import { updateEconomy, updateFoodStatus } from "./economy";
export function updateLogistics(w: World) {
  if (!w.economy && w.tick % 60 === 0) {
    const grid = controlGrid(w);
    for (const faction of ["sheng", "shuo"] as const) {
      const sources = w.map.facilities.filter(
          (f) => f.owner === faction && f.food > 0,
        ),
        regions = sources.map((f) => reachable(w, faction, f.position, grid));
      for (const a of w.armies.filter((a) => a.factionId === faction))
        a.supplied = regions.some(
          (r) =>
            r[
              Math.floor(a.position.y) * w.map.size + Math.floor(a.position.x)
            ] === 1,
        );
    }
  }
  for (const a of w.armies) {
    const n = strength(a);
    if (!n) continue;
    a.food = clamp(
      a.food -
        ((balance.logistics.foodPerMinute * n) / 4200) *
          (a.status === "marching" ? 1.2 : 1),
    );
    if (w.economy) {
      updateFoodStatus(w, a);
      if (a.food === 0) {
        a.morale = clamp(a.morale - 0.16);
        a.organization = clamp(a.organization - 0.2);
        if (w.tick % 60 === 0) {
          const loss =
            !a.morale && !a.organization
              ? Math.ceil((a.formationStrength ?? a.initialStrength) * 0.1)
              : Math.ceil(n * 0.01);
          inflictLosses(a, Math.max(1, loss));
          if (!strength(a))
            w.events.push({
              tick: w.tick,
              factionId: a.factionId,
              text: a.name + "长期断粮，余部离散。",
            });
        }
        continue;
      }
    } else if (a.supplied) {
      const source = w.map.facilities
        .filter((f) => f.owner === a.factionId && f.food > 0)
        .sort(
          (x, y) =>
            distance(x.position, a.position) - distance(y.position, a.position),
        )[0];
      if (source) {
        const amount = Math.min(
          100 - a.food,
          balance.logistics.resupplyPerMinute,
          source.food / (n * 0.01),
        );
        source.food -= amount * n * 0.01;
        a.food += amount;
      }
    }
    if (
      a.status === "resting" ||
      a.status === "idle" ||
      a.status === "defending" ||
      a.status === "routed"
    ) {
      const rate =
        a.status === "resting" ? balance.logistics.restPerMinute : 0.012;
      const supply = a.food >= 60 ? 1 : 0.35;
      a.stamina = clamp(a.stamina + rate * supply);
      a.organization = clamp(a.organization + rate * 0.65 * supply);
      a.morale = clamp(a.morale + rate * 0.3 * supply);
    }
    if (a.food < 20) {
      a.morale = clamp(a.morale - 0.008);
      a.organization = clamp(a.organization - 0.004);
      if (a.food === 0 && w.tick % 60 === 0)
        inflictLosses(a, Math.max(1, Math.floor(n * 0.001)));
    }
  }
  updateRally(w);
  if (w.economy) updateEconomy(w);
}

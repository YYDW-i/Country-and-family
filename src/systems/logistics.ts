import { isConcealed } from "./ambush";
import { MAX_MORALE, MINUTES_PER_DAY } from "./rations";
import type { World, Army } from "../core/types";
import { clamp, strength } from "../core/world";
import { controlGrid, reachable } from "./territory";
import { distance } from "./map";
import { inflictLosses } from "./combat";
import balance from "../../data/balance.json";
import { updateRally } from "./rally";
import { updateEconomy, updateFoodStatus } from "./economy";
// A line of opponents all on one side is not an encirclement.
export function surrounded(w: World, a: Army) {
  if (isConcealed(a)) return false;
  const angles: number[] = [];
  for (const other of w.armies) {
    if (
      other.factionId === a.factionId ||
      other.status === "routed" ||
      isConcealed(other) ||
      distance(a.position, other.position) > 6 ||
      !strength(other)
    )
      continue;
    angles.push(
      Math.atan2(
        other.position.y - a.position.y,
        other.position.x - a.position.x,
      ),
    );
  }
  if (angles.length < 2) return false;
  angles.sort((x, y) => x - y);
  return angles.every(
    (angle, i) =>
      (angles[i + 1] ?? angles[0] + Math.PI * 2) - angle <= Math.PI + 1e-8,
  );
}
export function updateLogistics(
  w: World,
  moved = new Set<string>(),
  engaged = new Set<string>(),
  forced = new Set<string>(),
) {
  const capacity = w.economy?.rations.capacity ?? 100;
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
    a.autoResting = false;
    const consumption = forced.has(a.id) ? 2.5 : 1;
    a.food = w.economy
      ? a.food <= consumption / MINUTES_PER_DAY + 1e-9
        ? 0
        : a.food - consumption / MINUTES_PER_DAY
      : clamp(
          a.food -
            ((consumption * balance.logistics.foodPerMinute * n) / 4200) *
              (a.status === "marching" ? 1.2 : 1),
        );
    if (w.economy) {
      updateFoodStatus(w, a);
      if (a.food === 0) {
        a.morale = clamp(a.morale - 0.16, 0, MAX_MORALE);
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
    const stationary =
      !moved.has(a.id) && !engaged.has(a.id) && a.status !== "fighting";
    if (stationary) {
      a.autoResting = a.status !== "routed";
      const rate = a.autoResting ? balance.logistics.restPerMinute : 0.012;
      const supply = a.food >= capacity * 0.6 ? 1 : 0.35;
      a.stamina = clamp(a.stamina + rate * supply);
      a.organization = clamp(a.organization + rate * 0.65 * supply);
      if (a.morale < 100) a.morale = clamp(a.morale + rate * 0.3 * supply);
    }
    if (w.tick % 10 === 0 && surrounded(w, a))
      a.morale = Math.max(0, a.morale - 0.4);
    if (a.food < capacity * 0.2) {
      a.morale = Math.max(0, a.morale - 0.008);
      a.organization = clamp(a.organization - 0.004);
      if (a.food === 0 && w.tick % 60 === 0)
        inflictLosses(a, Math.max(1, Math.floor(n * 0.001)));
    }
  }
  updateRally(w);
  if (w.economy) updateEconomy(w);
}

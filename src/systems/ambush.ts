import type { Army, IntelContact, Point, World } from "../core/types";
import { strength } from "../core/world";
import { distance, terrainAt } from "./map";
import { canStand, destinationReservations, pathForArmy } from "./spacing";
import balance from "../../data/balance.json";
import units from "../../data/units.json";
export const isConcealed = (a: Army) =>
  a.ambush?.phase === "hidden" && strength(a) > 0 && a.status !== "routed";
export const ambushTerrain = (w: World, p: Point) =>
  ["hill", "forest"].includes(terrainAt(w.map, p));
export const nearbyKnownEnemy = (w: World, a: Army, p = a.position) =>
  Object.values(w.intelligence[a.factionId]).some(
    (c) =>
      c.current &&
      !c.destroyed &&
      c.kind !== "facility" &&
      c.factionId !== a.factionId &&
      distance(c.position, p) <= balance.ambush.safeDistance,
  );
export function cancelAmbush(a: Army) {
  delete a.ambush;
}
export function updateAmbush(w: World, a: Army) {
  const state = a.ambush,
    order = a.orders[0];
  if (!state) return false;
  if (
    !strength(a) ||
    a.status === "routed" ||
    !order ||
    order.id !== state.orderId
  ) {
    cancelAmbush(a);
    return true;
  }
  if (state.phase === "attacking" || state.phase === "impact") {
    const target = w.armies.find((b) => b.id === state.targetArmyId);
    if (
      !target ||
      !strength(target) ||
      isConcealed(target) ||
      w.tick >= (state.phase === "impact" ? state.impactUntil : state.expiresAt)
    )
      cancelAmbush(a);
    return false;
  }
  if (order.kind !== "ambush") {
    cancelAmbush(a);
    return true;
  }
  if (state.phase === "hidden") {
    if (!ambushTerrain(w, a.position)) {
      cancelAmbush(a);
      a.orders = [];
      a.status = "idle";
      return true;
    }
    return false;
  }
  if (nearbyKnownEnemy(w, a)) {
    cancelAmbush(a);
    a.orders = [];
    a.status = "idle";
    w.events.push({
      tick: w.tick,
      factionId: a.factionId,
      text: `${a.name}设伏准备被近处敌军打断，恢复普通行动。`,
    });
    return true;
  }
  if (order.path.length) return false;
  a.status = "idle";
  if (!ambushTerrain(w, a.position)) {
    cancelAmbush(a);
    a.orders = [];
    a.status = "idle";
    return true;
  }
  state.progress = Math.min(
    100,
    state.progress + 100 / balance.ambush.preparationTicks,
  );
  if (state.progress >= 100 - 1e-7) {
    state.progress = 100;
    state.phase = "hidden";
    w.events.push({
      tick: w.tick,
      factionId: a.factionId,
      text: `${a.name}已隐蔽，等待主动伏击，不会自动开火。`,
    });
    return true;
  }
  return false;
}
export function flankApproach(
  w: World,
  a: Army,
  c: IntelContact,
  reserved: Point[] = [],
) {
  const radius = Math.min(units[a.cohorts[0].troopType].range * 0.9, 4),
    points: Point[] = [];
  for (const side of [1, -1])
    for (const turn of [0, 0.25, -0.25]) {
      const angle = c.facing + (side * Math.PI) / 2 + turn;
      points.push({
        x: c.position.x + Math.cos(angle) * radius,
        y: c.position.y + Math.sin(angle) * radius,
      });
    }
  const plans = [];
  for (const p of points) {
    if (
      units[a.cohorts[0].troopType].range <= 3 &&
      terrainAt(w.map, {
        x: (p.x + c.position.x) / 2,
        y: (p.y + c.position.y) / 2,
      }) === "river"
    )
      continue;
    if (
      !canStand(w, a, p, new Set(), [], true) ||
      [...reserved, ...destinationReservations(w, a)].some(
        (q) => distance(p, q) < balance.movement.friendlySeparation,
      )
    )
      continue;
    const path = pathForArmy(w, a, a.position, p);
    if (!path.length) continue;
    let length = 0,
      last = a.position;
    for (const q of path) {
      length += distance(last, q);
      last = q;
    }
    if (length <= balance.ambush.maxApproach)
      plans.push({ destination: p, path, length });
  }
  return plans.sort((a, b) => a.length - b.length)[0] ?? null;
}
export function ambushBonus(w: World, a: Army, b: Army) {
  const state = a.ambush;
  if (
    !state ||
    state.targetArmyId !== b.id ||
    state.orderId !== a.orders[0]?.id
  )
    return 1;
  if (state.phase === "attacking" && w.tick < state.expiresAt) {
    state.phase = "impact";
    state.impactUntil = w.tick + balance.ambush.impactTicks;
  }
  return state.phase === "impact" && w.tick < state.impactUntil
    ? balance.ambush.impactMultiplier
    : 1;
}

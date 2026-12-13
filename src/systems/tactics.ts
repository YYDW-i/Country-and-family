import type { Army, World } from "../core/types";
import balance from "../../data/balance.json";
export const isCavalry = (a: Army) =>
  a.cohorts.every(
    (c) =>
      !c.count ||
      c.troopType === "lightCavalry" ||
      c.troopType === "heavyCavalry" ||
      c.troopType === "mountedRifles",
  );
export const isInfantry = (a: Army) =>
  a.cohorts.every(
    (c) =>
      !c.count ||
      ["lightInfantry", "heavyInfantry", "spearmen"].includes(c.troopType),
  );
export const inFormation = (a: Army) =>
  isInfantry(a) && a.orders[0]?.kind === "defend" && a.status !== "routed";
export function defenseFormation(a: Army) {
  return a.orders[0]?.kind === "defend" || a.status === "defending"
    ? isInfantry(a)
      ? balance.combat.formationDefense
      : balance.combat.guardDefense
    : 1;
}
export function chargeMultiplier(w: Pick<World, "tick">, a: Army) {
  return a.charge?.phase === "impact" && w.tick < a.charge.impactUntil
    ? balance.charge.impactMultiplier
    : 1;
}
export function prepareCharge(w: World, a: Army): boolean {
  const order = a.orders[0],
    old = a.charge;
  if (order?.kind !== "charge") {
    if (old && (old.phase === "preparing" || old.phase === "charging"))
      old.phase = "cooldown";
    if (old?.phase === "impact" && w.tick >= old.impactUntil)
      old.phase = "cooldown";
    return false;
  }
  if (old?.phase === "impact") {
    if (w.tick >= old.impactUntil) {
      old.phase = "cooldown";
      order.kind = "attack";
    }
    return false;
  }
  if (old?.orderId !== order.id) {
    a.charge = {
      orderId: order.id,
      phase: "preparing",
      progress: 0,
      runup: 0,
      impactUntil: 0,
      readyAt: old?.readyAt ?? 0,
    };
  }
  const c = a.charge!;
  if (c.phase === "preparing" && w.tick < c.readyAt) return true;
  if (c.phase === "preparing") {
    c.progress = Math.min(
      100,
      c.progress + 100 / balance.charge.preparationTicks,
    );
    if (c.progress >= 100 - 1e-8) {
      c.progress = 100;
      c.phase = "charging";
      a.stamina = Math.max(0, a.stamina - balance.charge.staminaCost);
      c.readyAt = w.tick + balance.charge.cooldownTicks;
      return false;
    }
    return true;
  }
  return false;
}
export function activateImpact(w: World, a: Army) {
  const c = a.charge;
  if (c?.phase === "charging" && c.runup < balance.charge.runupDistance) {
    c.phase = "cooldown";
    if (a.orders[0]?.kind === "charge") a.orders[0].kind = "attack";
    w.events.push({
      tick: w.tick,
      text: `${a.name}助跑不足，冲锋受阻，转入普通交战。`,
      factionId: a.factionId,
    });
    return;
  }
  if (c?.phase === "charging" && c.runup >= balance.charge.runupDistance) {
    c.phase = "impact";
    c.impactUntil = w.tick + balance.charge.impactTicks;
    c.readyAt = w.tick + balance.charge.cooldownTicks;
  }
}

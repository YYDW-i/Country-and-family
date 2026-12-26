import { recordReview } from "./review";
import units from "../../data/units.json";
import { strength } from "../core/world";
import type { Faction } from "../core/types";
import type { Army, World } from "../core/types";
import balance from "../../data/balance.json";
export const isRangedInfantry = (a: Army) =>
  ["archers", "rifleInfantry", "machineGunners"].includes(
    a.cohorts[0].troopType,
  );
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

// 行动以固定模拟步为单位，持续时间和冷却均从按下军令时计算。
const phalanx = {
  name: "方阵推进",
  attack: 1.3,
  defense: 1.4,
  speed: 0.75,
  range: 0,
  duration: 120,
  cooldown: 450,
  extra: 0,
};
const volley = {
  name: "万箭齐发",
  attack: 1.8,
  defense: 1,
  speed: 1,
  range: 21,
  duration: 40,
  cooldown: 360,
  extra: 2,
};
const rifle = {
  name: "交替掩护",
  attack: 1.25,
  defense: 1.25,
  speed: 1,
  range: 9,
  duration: 100,
  cooldown: 400,
  extra: 0,
};
const machine = {
  name: "火力压制",
  attack: 1.55,
  defense: 1,
  speed: 0.55,
  range: 14,
  duration: 60,
  cooldown: 420,
  extra: 1,
};
const engineer = {
  name: "破障突击",
  attack: 1.35,
  defense: 1.35,
  speed: 1.15,
  range: 0,
  duration: 80,
  cooldown: 420,
  extra: 0,
};
export function specialty(a: Army) {
  switch (a.cohorts[0].troopType) {
    case "archers":
      return volley;
    case "rifleInfantry":
      return rifle;
    case "machineGunners":
      return machine;
    case "engineers":
      return engineer;
    case "mountedRifles":
    case "lightCavalry":
    case "heavyCavalry":
      return null;
    default:
      return phalanx;
  }
}
export function activeSkill(w: Pick<World, "tick">, a: Army) {
  return a.skill && w.tick < a.skill.until && a.status !== "routed"
    ? specialty(a)
    : null;
}
export function attackRange(w: World, a: Army) {
  return activeSkill(w, a)?.range || units[a.cohorts[0].troopType].range;
}
export function activateSkill(w: World, faction: Faction, ids: string[]) {
  const group = w.armies.filter(
    (a) => a.factionId === faction && ids.includes(a.id),
  );
  const skill = group.length && specialty(group[0]);
  if (
    w.phase !== "battle" ||
    w.result ||
    !skill ||
    group.length !== ids.length ||
    group.some((a) => !strength(a) || specialty(a) !== skill)
  )
    return { ok: false, message: "请在战斗中选择技能相同的军团" };
  if (
    group.some(
      (a) =>
        a.status === "routed" ||
        a.ambush ||
        !a.food ||
        !a.stamina ||
        (a.skill?.readyAt ?? 0) > w.tick,
    )
  )
    return { ok: false, message: "军团溃散、设伏、断粮、体力耗尽或技能冷却中" };
  for (const a of group)
    a.skill = {
      until: w.tick + skill.duration,
      readyAt: w.tick + skill.cooldown,
    };
  const message =
    group.map((a) => a.name).join("、") +
    "发动" +
    skill.name +
    "，持续" +
    skill.duration / 10 +
    "秒";
  if (faction === "sheng") recordReview(w, message);
  w.events.push({ tick: w.tick, text: message, factionId: faction });
  return { ok: true, message };
}

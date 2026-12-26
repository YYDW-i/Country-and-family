import { findFreePosition } from "./spacing";
import { armyLosses } from "./rally";
import type { Army, World, TroopType } from "../core/types";
import units from "../../data/units.json";
import { average, clamp, createWorld, strength, veterans } from "../core/world";
import balance from "../../data/balance.json";
import scenarios from "../../data/scenarios.json";
import { nextLongMarch } from "../history/campaign";
import { placeInheritedArmies } from "./deployment";
const ok = (message: string, id?: string) => ({ ok: true, message, id });
const fail = (message: string) => ({
  ok: false,
  message,
  id: undefined as string | undefined,
});
function editable(w: World, id: string) {
  return w.phase === "camp" || w.phase === "report"
    ? w.armies.find((a) => a.id === id && a.factionId === "sheng")
    : undefined;
}
export function trainingGain(recruits: number, mentors: number, quality = 0.8) {
  if (!recruits) return 0;
  return (
    balance.training.base *
    (1 +
      balance.training.mentorMultiplier *
        Math.min(1, mentors / (0.25 * recruits)) *
        clamp(quality, 0, 1))
  );
}
export function rearm(w: World, id: string, type: TroopType) {
  const a = editable(w, id);
  if (!a || !Object.hasOwn(units, type)) return fail("仅军营中可改编兵种");
  const cost = Math.ceil(strength(a) * 0.3);
  if (w.resources.sheng.equipment < cost) return fail("改编军械不足");
  a.cohorts.forEach((c) => (c.troopType = type));
  w.resources.sheng.equipment -= cost;
  return ok(`改编为${units[type].name}，消耗${cost}军械`);
}
export function train(w: World, id: string, days: number) {
  const a = editable(w, id);
  if (!a) return fail("仅战前、战后允许训练");
  if (!Number.isInteger(days) || days < 1 || days > 60)
    return fail("训练天数须为1至60日");
  const recruits = a.cohorts.filter((c) => c.experience < 20),
    r = recruits.reduce((n, c) => n + c.count, 0);
  if (!r) return fail("没有需要初级训练的新兵");
  const food = Math.ceil(strength(a) * days * 0.04);
  if (w.resources.sheng.food < food) return fail("训练粮草不足");
  const gain = trainingGain(r, veterans(a));
  for (const c of recruits)
    c.training = Math.max(c.training, Math.min(75, c.training + gain * days));
  w.resources.sheng.food -= food;
  w.campDays += days;
  w.events.push({
    tick: w.tick,
    text: `${a.name}完成${days}日训练，训练均值${average(a, "training").toFixed(1)}。`,
    factionId: "sheng",
  });
  return ok(`完成${days}日训练，消耗粮草${food}`);
}
export function reinforce(w: World, id: string, count: number) {
  const a = editable(w, id);
  if (!a) return fail("仅战前、战后允许补员");
  const r = w.resources.sheng;
  if (!Number.isInteger(count) || count <= 0 || strength(a) + count > 10000)
    return fail("军团人数上限10000");
  if (r.recruits < count || r.equipment < count || r.food < count * 0.1)
    return fail("预备兵员、军械或粮草不足");
  r.recruits -= count;
  a.recruitsTotal = (a.recruitsTotal ?? 0) + count;
  r.equipment -= count;
  r.food -= count * 0.1;
  a.cohorts.push({
    id: `recruit-${++w.nextOrder}`,
    troopType: a.cohorts[0].troopType,
    count,
    training: 15,
    experience: 0,
    equipment: 65,
    engagement: 0,
    battleStartCount: count,
    battleStartExperience: 0,
  });
  w.events.push({
    tick: w.tick,
    text: `${a.name}补入${count}名新兵，老兵占比${Math.round((veterans(a) / strength(a)) * 100)}%。`,
    factionId: "sheng",
  });
  return ok(`补入${count}名新兵`);
}
export function splitArmy(w: World, id: string) {
  const a = editable(w, id);
  if (
    !a ||
    strength(a) < 1000 ||
    w.armies.filter((a) => a.factionId === "sheng").length >= 16
  )
    return fail("军团至少1000人，且最多16支军团");
  const b: Army = structuredClone(a);
  const free = findFreePosition(w, { ...b, id: "" }, a.position);
  if (!free) return fail("附近没有足够的分兵空间");
  b.position = free;
  b.id = `split-${++w.nextOrder}`;
  b.name = a.name + "别部";
  b.orders = [];
  b.lossCarry = 0;
  let target = Math.floor(strength(a) / 2);
  const portions = a.cohorts.map((c) => Math.floor(c.count / 2));
  let left = target - portions.reduce((n, c) => n + c, 0);
  for (let i = 0; i < portions.length && left > 0; i++) {
    if (a.cohorts[i].count % 2) {
      portions[i]++;
      left--;
    }
  }
  b.cohorts = a.cohorts.map((c, i) => ({
    ...c,
    id: `${b.id}-${i}`,
    count: portions[i],
  }));
  a.cohorts.forEach((c, i) => (c.count -= portions[i]));
  w.armies.push(b);
  return ok("军团已分拆，人数与素质守恒", b.id);
}
export function mergeArmies(w: World, keepId: string, otherId: string) {
  const a = editable(w, keepId),
    b = editable(w, otherId);
  if (!a || !b || a === b || strength(a) + strength(b) > 10000)
    return fail("请选择两支不同军团，合编后不得超过10000人");
  const n = strength(a),
    m = strength(b);
  for (const key of [
    "morale",
    "organization",
    "stamina",
    "food",
    "equipmentReserve",
  ] as const)
    a[key] = (a[key] * n + b[key] * m) / Math.max(1, n + m);
  a.cohorts.push(...b.cohorts);
  a.history.push(...b.history);
  a.honors = [...new Set([...a.honors, ...b.honors])];
  a.initialStrength += b.initialStrength;
  w.armies = w.armies.filter((c) => c.id !== b.id);
  return ok("军团合编完成，保留全部兵员分组");
}
export function transferVeterans(
  w: World,
  fromId: string,
  toId: string,
  count: number,
) {
  const a = editable(w, fromId),
    b = editable(w, toId);
  if (
    !a ||
    !b ||
    a === b ||
    !Number.isInteger(count) ||
    count < 1 ||
    veterans(a) < count ||
    strength(b) + count > 10000
  )
    return fail("骨干数量或目标军团不合法");
  let left = count;
  for (const c of a.cohorts.filter((c) => c.experience >= 40)) {
    const n = Math.min(left, c.count);
    if (n) {
      b.cohorts.push({ ...c, id: `mentor-${++w.nextOrder}`, count: n });
      c.count -= n;
      left -= n;
    }
  }
  return ok(`已调拨${count}名老兵，原军团不再重复使用这些骨干`);
}
export function settleBattle(w: World) {
  if (!w.result || w.settled) return;
  for (const a of w.armies) {
    const before = a.cohorts.map(
      (c) => c.battleStartExperience ?? c.experience,
    );
    const fought = a.cohorts.some((c) => c.engagement > 0);
    if (fought) {
      a.battlesParticipated++;
      if (w.result.winner === a.factionId) a.battlesWon++;
      for (const c of a.cohorts)
        c.experience = clamp(
          c.experience +
            Math.min(12, Math.sqrt(c.engagement) / 8) *
              (1 - c.experience / 100),
        );
    }
    a.history.push({
      groups: a.cohorts.map((c, i) => ({
        id: c.id,
        troopType: c.troopType,
        survivors: c.count + (c.returnees ?? 0),
        losses: Math.max(
          0,
          (c.battleStartCount ?? c.count) - c.count - (c.returnees ?? 0),
        ),
        experienceBefore: before[i],
        experienceAfter: c.experience,
        training: c.training,
      })),
      scenarioId: w.scenarioId,
      won: w.result.winner === a.factionId,
      losses: armyLosses(a),
      recruits: 0,
      training: average(a, "training"),
    });
    if (
      w.result.winner === a.factionId &&
      fought &&
      !a.honors.includes("临阵不退")
    )
      a.honors.push("临阵不退");
  }
  w.settled = true;
}
export function nextCampaign(w: World): World {
  if (w.training) throw new Error("本次训练为独立对局，请重新选择剧本");
  if (!w.result || w.result.winner !== "sheng")
    throw new Error("战役胜利后方可进入下一战");
  if (w.longMarch) {
    settleBattle(w);
    return nextLongMarch(w);
  }
  const index = scenarios.findIndex((s) => s.id === w.scenarioId);
  if (index >= scenarios.length - 1) throw new Error("三大战役已完成");
  settleBattle(w);
  const next = createWorld(scenarios[index + 1].id, w.rng, w.map.size);
  next.campaignIndex = index + 1;
  next.nextOrder = w.nextOrder;
  next.phase = "camp";
  next.difficulty = w.difficulty;
  const inherited = w.armies
    .filter((a) => a.factionId === "sheng" && strength(a) > 0)
    .map((a) => structuredClone(a));
  const defaults = next.armies.filter((a) => a.factionId === "sheng");
  for (let i = 0; i < inherited.length; i++) {
    const a = inherited[i];
    a.position = { x: 30 + (i % 3) * 7, y: 54 + Math.floor(i / 3) * 13 };
    a.status = "idle";
    delete a.supplyPaused;
    delete a.marchUntil;
    delete a.skill;
    delete a.charge;
    delete a.ambush;
    delete a.combat;
    a.orders = [];
    a.formationStrength ??= a.initialStrength;
    delete a.strengthRoutTriggered;
    delete a.rallyBlockedSupportIds;
    a.initialStrength = strength(a);
    a.lossCarry = 0;
    a.cohorts.forEach((c) => {
      c.engagement = 0;
      c.battleStartCount = c.count;
      c.battleStartExperience = c.experience;
    });
  }
  next.armies = [
    ...inherited,
    ...defaults
      .filter((a) => Number(a.id.slice(1)) >= scenarios[index].armyCount)
      .slice(
        0,
        Math.max(
          0,
          128 -
            inherited.length -
            next.armies.filter((a) => a.factionId === "shuo").length,
        ),
      ),
    ...next.armies.filter((a) => a.factionId === "shuo"),
  ];
  placeInheritedArmies(next);
  next.resources.sheng = {
    food: w.resources.sheng.food + 70000,
    equipment: w.resources.sheng.equipment + 6000,
    recruits: w.resources.sheng.recruits + 4000,
  };
  return next;
}

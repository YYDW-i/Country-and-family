import { validIdentity } from "../core/identity";
import { checkTheater } from "../kingdoms/realm";
import { validateReview } from "../systems/review";
import { attributeLimit, MAX_MORALE } from "../systems/rations";
import type { World } from "../core/types";
import { packMap, unpackMap } from "./mapCodec";
import { passable } from "../systems/map";
import { MAX_WAYPOINTS } from "../systems/supplyRoutes";
import { refreshAttackRoute } from "../systems/attackRoutes";
import units from "../../data/units.json";
import {
  allScenarios as scenarios,
  longMarchStages,
  marchStage,
} from "../history/catalog";
import { settleFriendlyPositions } from "../systems/spacing";
import { ambushTerrain } from "../systems/ambush";
import { validateHistoricalMap } from "./historicalMap";
import { startingPositions } from "../systems/customMaps";
import { validateEconomy } from "../systems/economy";
import { trainingRules } from "../systems/training";
const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++)
    h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16);
};
export function serialize(w: World) {
  if (w.duel || (w.mode !== undefined && w.mode !== "training"))
    throw new Error("存档模式不支持");
  const payload = JSON.stringify({
    ...w,
    map: packMap(w.map),
    mode: "training",
  });
  return JSON.stringify({
    format: "shanhe-save",
    version: 1,
    checksum: hash(payload),
    payload,
  });
}
export function deserialize(text: string): World {
  try {
    if (text.length > 8000000) throw new Error("存档过大");
    const parsed = JSON.parse(text);
    let w: World;
    if (parsed.format === "shanhe-save") {
      if (
        parsed.version !== 1 ||
        typeof parsed.payload !== "string" ||
        hash(parsed.payload) !== parsed.checksum
      )
        throw new Error("版本不支持或校验失败");
      w = JSON.parse(parsed.payload);
    } else {
      if (parsed.schemaVersion !== 0) throw new Error("未知存档格式");
      w = { ...parsed, schemaVersion: 1, campDays: parsed.campDays ?? 0 };
    }
    w.map = unpackMap(w.map);
    validate(w);
    if (w.theater !== undefined) checkTheater(w);
    validateReview(w);
    w.mode = "training";
    for (const a of w.armies) a.formationStrength ??= a.initialStrength;
    if (settleFriendlyPositions(w)) {
      for (const a of w.armies)
        if (a.orders[0]?.attackVia) refreshAttackRoute(w, a, a.orders[0], true);
    }
    return w;
  } catch (e) {
    throw new Error(
      `无法读取存档：${e instanceof Error ? e.message : "数据损坏"}`,
    );
  }
}
function validate(w: World) {
  if (w.duel || (w.mode !== undefined && w.mode !== "training"))
    throw new Error("存档模式不支持");
  const ensure = (v: unknown, message: string) => {
    if (!v) throw new Error(message);
  };
  const num = (v: unknown, min = 0, max = Number.MAX_SAFE_INTEGER) =>
    typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
  const int = (v: unknown, min = 0, max = Number.MAX_SAFE_INTEGER) =>
    num(v, min, max) && Number.isInteger(v);
  const str = (v: unknown) =>
    typeof v === "string" && v.length > 0 && v.length < 2000;
  const point = (p: { x: number; y: number }) =>
    p &&
    num(p.x, 0, (w.map?.size ?? 0) - 0.000001) &&
    num(p.y, 0, (w.map?.size ?? 0) - 0.000001);
  ensure(
    w && w.schemaVersion === 1 && scenarios.some((s) => s.id === w.scenarioId),
    "战役或数据版本无效",
  );
  if (marchStage(w.scenarioId)) {
    const h = w.longMarch;
    ensure(
      h &&
        int(h.stage, 0, 12) &&
        longMarchStages[h.stage]?.id === w.scenarioId.slice(3) &&
        Array.isArray(h.completed) &&
        h.completed.length <= 13 &&
        h.completed.every((id) =>
          longMarchStages.slice(0, h.stage).some((s) => `lm-${s.id}` === id),
        ) &&
        int(h.initialStrength, 1) &&
        int(h.detachedStrength) &&
        (h.limit === undefined || int(h.limit / 1440, 1, 365)) &&
        (h.opening === undefined || (w.economy && h.opening)) &&
        (h.holdTicks === undefined || int(h.holdTicks)) &&
        (h.reachedObjectives === undefined ||
          (Array.isArray(h.reachedObjectives) &&
            h.reachedObjectives.length <= 20 &&
            new Set(h.reachedObjectives).size === h.reachedObjectives.length &&
            h.reachedObjectives.every((id) =>
              w.map.battlefield?.checkpoints.some((z) => z.id === id),
            ))),
      "长征进度损坏",
    );
  } else ensure(w.longMarch === undefined, "战役与长征进度不符");
  ensure(
    int(w.tick) &&
      num(w.accumulator, 0, 0.100001) &&
      int(w.rng, 0, 4294967295) &&
      int(w.seed, 0, 4294967295) &&
      int(w.nextOrder) &&
      int(w.campDays),
    "时间或随机状态无效",
  );
  ensure(
    ["camp", "deployment", "battle", "report"].includes(w.phase) &&
      ["easy", "normal", "hard"].includes(w.difficulty) &&
      int(w.campaignIndex, 0, 2) &&
      typeof w.settled === "boolean",
    "战役状态无效",
  );
  ensure(
    w.map &&
      w.map.id === w.scenarioId &&
      [128, 256, 384].includes(w.map.size) &&
      Array.isArray(w.map.cells) &&
      w.map.cells.length === w.map.size * w.map.size &&
      w.map.cells.every((c) =>
        [
          "plain",
          "road",
          "hill",
          "forest",
          "mountain",
          "marsh",
          "river",
          "bridge",
        ].includes(c),
      ),
    "地图损坏",
  );
  if (w.map.customName !== undefined)
    ensure(
      w.training &&
        w.scenarioId === "linchuan" &&
        str(w.map.customName) &&
        w.map.customName.length <= 16,
      "自绘战场无效",
    );
  validateHistoricalMap(w.map.battlefield, w.map.size);
  if (w.map.seat !== undefined)
    ensure(
      w.map.size === 256 &&
        typeof w.map.seat === "string" &&
        w.theater?.to === w.map.seat,
      "城邑地形与战场不符",
    );
  ensure(
    !w.map.battlefield || !!marchStage(w.scenarioId),
    "历史地图与战役不符",
  );
  ensure(
    Array.isArray(w.map.facilities) &&
      (w.map.customName
        ? w.map.facilities.length <= 32
        : w.map.facilities.length === 5),
    "设施损坏",
  );
  ensure(
    new Set(w.map.facilities.map((f) => f.id)).size ===
      w.map.facilities.length &&
      (w.map.customName
        ? ["west", "city"]
        : ["west", "north", "south", "city", "pass"]
      ).every((id) => w.map.facilities.filter((f) => f.id === id).length === 1),
    "设施ID缺失或重复",
  );
  for (const f of w.map.facilities)
    ensure(
      str(f.id) &&
        str(f.name) &&
        (f.besieged === undefined || typeof f.besieged === "boolean") &&
        (f.hp === undefined || int(f.hp, 0, f.type === "pass" ? 900 : 1200)) &&
        (f.origin === undefined ||
          [null, "sheng", "shuo"].includes(f.origin)) &&
        (f.incomeShare === undefined || int(f.incomeShare, 0, 999999)) &&
        point(f.position) &&
        num(f.food) &&
        num(f.capture, -180, 180) &&
        [null, "sheng", "shuo"].includes(f.owner) &&
        ["city", "camp", "pass", "bridge"].includes(f.type),
      "设施无效",
    );
  if (w.map.customName) {
    ensure(
      w.map.facilities.every(
        (f) => Number.isInteger(f.position.x) && Number.isInteger(f.position.y),
      ),
      "自绘据点无效",
    );
    startingPositions(w.map);
  }
  ensure(
    Array.isArray(w.armies) && w.armies.length > 0 && w.armies.length <= 128,
    "军团数据损坏",
  );
  const ids = new Set<string>(),
    cohortIds = new Set<string>();
  for (const a of w.armies) {
    if (a.ai)
      ensure(
        ["main", "flank", "guard"].includes(a.ai.role) &&
          int(a.ai.decisionAt) &&
          int(a.ai.ambushUntil) &&
          typeof a.ai.splitUsed === "boolean" &&
          typeof a.ai.recovering === "boolean" &&
          (a.ai.objectiveId === undefined ||
            w.map.facilities.some((f) => f.id === a.ai!.objectiveId)),
        "AI状态损坏",
      );
    ensure(
      a.ambush === undefined ||
        (a.ambush !== null && typeof a.ambush === "object"),
      "埋伏状态损坏",
    );
    if (a.ambush) {
      const s = a.ambush,
        o = a.orders?.[0];
      ensure(
        ["preparing", "hidden", "attacking", "impact"].includes(s.phase) &&
          str(s.orderId) &&
          num(s.progress, 0, 100) &&
          int(s.expiresAt) &&
          int(s.impactUntil) &&
          o?.id === s.orderId &&
          (s.targetArmyId === undefined ||
            w.armies.some(
              (b) => b.id === s.targetArmyId && b.factionId !== a.factionId,
            )),
        "埋伏状态损坏",
      );
      ensure(
        ["preparing", "hidden"].includes(s.phase)
          ? o.kind === "ambush" &&
              ambushTerrain(w, o.target) &&
              (s.phase !== "hidden" ||
                (ambushTerrain(w, a.position) && !o.path.length))
          : o.kind === "attack" && s.targetArmyId === o.targetArmyId,
        "埋伏军令或地形无效",
      );
    }
    ensure(
      (a.formationStrength === undefined || int(a.formationStrength)) &&
        (a.strengthRoutTriggered === undefined ||
          typeof a.strengthRoutTriggered === "boolean") &&
        (a.rallyBlockedSupportIds === undefined ||
          (Array.isArray(a.rallyBlockedSupportIds) &&
            a.rallyBlockedSupportIds.length <= 128 &&
            a.rallyBlockedSupportIds.every(str) &&
            new Set(a.rallyBlockedSupportIds).size ===
              a.rallyBlockedSupportIds.length)),
      "军团初始人数或集结记录无效",
    );
    if (a.combat)
      ensure(
        (a.combat.skillName === undefined || str(a.combat.skillName)) &&
          (a.combat.skillMultiplier === undefined ||
            num(a.combat.skillMultiplier, 1, 2)),
        "战技记录无效",
      );
    if (a.skill !== undefined)
      ensure(
        a.skill &&
          int(a.skill.until) &&
          int(a.skill.readyAt, a.skill.until, w.tick + 450),
        "军团技能状态无效",
      );
    if (a.charge) {
      const c = a.charge;
      ensure(
        str(c.orderId) &&
          ["preparing", "charging", "impact", "cooldown"].includes(c.phase) &&
          num(c.progress, 0, 100) &&
          num(c.runup) &&
          int(c.impactUntil) &&
          int(c.readyAt),
        "冲锋状态损坏",
      );
    }
    ensure(
      str(a.id) &&
        !ids.has(a.id) &&
        str(a.name) &&
        ["sheng", "shuo"].includes(a.factionId) &&
        point(a.position) &&
        passable(w.map, a.position) &&
        num(a.facing, -100, 100),
      "军团位置或标识无效",
    );
    ids.add(a.id);
    ensure(
      [
        "idle",
        "marching",
        "defending",
        "resting",
        "fighting",
        "retreating",
        "routed",
      ].includes(a.status),
      "军团状态无效",
    );
    ensure(
      [a.autoResting, a.guardResting, a.encircled].every(
        (flag) => flag === undefined || typeof flag === "boolean",
      ),
      "休整标记无效",
    );
    for (const key of [
      "morale",
      "organization",
      "stamina",
      "food",
      "equipmentReserve",
    ] as const)
      ensure(
        num(a[key], 0, attributeLimit(key, w.economy?.rations)),
        "军团属性超出范围",
      );
    ensure(
      Array.isArray(a.cohorts) &&
        a.cohorts.length > 0 &&
        a.cohorts.length < 256,
      "兵员分组无效",
    );
    for (const c of a.cohorts) {
      if (c.returnees !== undefined)
        ensure(
          w.economy?.recruitment === "routed" &&
            a.status === "routed" &&
            a.food > 0 &&
            a.cohorts.every((g) => !g.count) &&
            int(c.returnees, 1, 50000) &&
            int(c.battleStartCount) &&
            c.returnees <= Math.ceil(c.battleStartCount! / 2),
          "溃兵记录无效",
        );
      ensure(
        c.origin === undefined ||
          [
            "red1",
            "red3",
            "red5",
            "red8",
            "red9",
            "column1",
            "column2",
          ].includes(c.origin),
        "兵员建制来源无效",
      );
      ensure(
        str(c.id) &&
          !cohortIds.has(c.id) &&
          Object.hasOwn(units, c.troopType) &&
          int(c.count, 0, 100000) &&
          num(c.training, 0, 100) &&
          num(c.experience, 0, 100) &&
          num(c.equipment, 0, 100) &&
          int(c.engagement),
        "兵员分组超出范围",
      );
      cohortIds.add(c.id);
    }
    ensure(
      (a.marchUntil === undefined || int(a.marchUntil, 0, w.tick + 100)) &&
        (a.supplyPaused === undefined || typeof a.supplyPaused === "boolean"),
      "军团行军或运粮状态无效",
    );
    ensure(Array.isArray(a.orders) && a.orders.length < 256, "命令队列无效");
    for (const o of a.orders)
      ensure(
        str(o.id) &&
          (o.source === undefined || ["manual", "auto"].includes(o.source)) &&
          (o.destination === undefined ||
            (point(o.destination) && passable(w.map, o.destination))) &&
          [
            "move",
            "forcedMarch",
            "attack",
            "charge",
            "defend",
            "rest",
            "retreat",
            "ambush",
          ].includes(o.kind) &&
          (o.runupUntil === undefined ||
            (o.kind === "attack" && !!o.targetArmyId && int(o.runupUntil))) &&
          (o.attackVia === undefined ||
            (o.kind === "attack" &&
              !!o.targetArmyId &&
              o.source !== "auto" &&
              o.runupUntil === undefined &&
              o.id !== a.ambush?.orderId &&
              Array.isArray(o.attackVia) &&
              o.attackVia.length > 0 &&
              o.attackVia.length <= MAX_WAYPOINTS &&
              o.attackVia.every((p) => point(p) && passable(w.map, p)))) &&
          (o.garrisonId === undefined ||
            ((o.kind === "move" ||
              (o.kind === "defend" && o.path.length === 0)) &&
              !o.targetArmyId &&
              w.map.facilities.some(
                (f) => f.id === o.garrisonId && f.type !== "bridge",
              ))) &&
          (o.targetSiteId === undefined ||
            (o.kind === "attack" &&
              !o.targetArmyId &&
              w.map.facilities.some(
                (f) => f.id === o.targetSiteId && f.type !== "bridge",
              ))) &&
          (o.targetArmyId === undefined ||
            (str(o.targetArmyId) &&
              w.armies.some(
                (b) => b.id === o.targetArmyId && b.factionId !== a.factionId,
              ))) &&
          point(o.target) &&
          int(o.issuedAt) &&
          ["active", "queued"].includes(o.state) &&
          Array.isArray(o.path) &&
          o.path.length <= w.map.size * w.map.size &&
          o.path.every((p) => point(p) && passable(w.map, p)),
        "路径命令损坏",
      );
    ensure(
      int(a.initialStrength) &&
        num(a.lossCarry, 0, 128) &&
        typeof a.supplied === "boolean" &&
        Array.isArray(a.history) &&
        Array.isArray(a.honors) &&
        int(a.battlesParticipated) &&
        int(a.battlesWon) &&
        str(a.founded),
      "军团档案损坏",
    );
  }
  if (w.identity !== undefined)
    ensure(w.training && validIdentity(w.identity), "军号或国号无效");
  if (w.training !== undefined) {
    ensure(
      !w.longMarch &&
        w.economy &&
        w.training &&
        ["capture", "defend", "annihilate"].includes(w.training.victory),
      "训练剧本无效",
    );
    const rules = trainingRules(
      w.scenarioId,
      w.training.victory,
      w.training.limit / 1440,
    );
    ensure(
      w.training.limit === rules.limit && w.training.target === rules.target,
      "训练目标或时限无效",
    );
  }
  if (w.economy !== undefined) {
    ensure(w.economy, "军费无效");
    validateEconomy(w);
  }
  for (const faction of ["sheng", "shuo"] as const) {
    const r = w.resources[faction];
    ensure(r && num(r.food) && int(r.equipment) && int(r.recruits), "资源无效");
    ensure(
      w.intelligence[faction] && typeof w.intelligence[faction] === "object",
      "情报损坏",
    );
    for (const c of Object.values(w.intelligence[faction]))
      ensure(
        str(c.id) &&
          point(c.position) &&
          int(c.seenAt) &&
          c.seenAt <= w.tick &&
          typeof c.current === "boolean" &&
          ["vague", "basic", "detailed"].includes(c.level) &&
          (c.status === undefined ||
            [
              "idle",
              "marching",
              "defending",
              "resting",
              "fighting",
              "retreating",
              "routed",
            ].includes(c.status)) &&
          (c.food === undefined ||
            num(c.food, 0, w.economy?.rations.capacity ?? 100)) &&
          (c.morale === undefined || num(c.morale, 0, MAX_MORALE)) &&
          (c.organization === undefined || num(c.organization, 0, 100)) &&
          (c.combat === undefined ||
            (c.combat &&
              (c.combat.skillName === undefined || str(c.combat.skillName)) &&
              (c.combat.skillMultiplier === undefined ||
                num(c.combat.skillMultiplier, 1, 2)) &&
              str(c.combat.targetName) &&
              str(c.combat.targetArmyId) &&
              int(c.combat.tick, 0, w.tick) &&
              num(c.combat.directionMultiplier) &&
              num(c.combat.defenseMultiplier) &&
              num(c.combat.chargeMultiplier))) &&
          (c.count === null || int(c.count)) &&
          (c.type === null || Object.hasOwn(units, c.type)),
        "情报数据无效",
      );
  }
  ensure(
    Array.isArray(w.events) &&
      w.events.length <= 1000 &&
      w.events.every((e) => int(e.tick) && str(e.text)) &&
      Array.isArray(w.aiLog) &&
      w.aiLog.length <= 200,
    "事件记录无效",
  );
  if (w.result)
    ensure(
      ["sheng", "shuo"].includes(w.result.winner) &&
        str(w.result.reason) &&
        int(w.result.tick),
      "战果损坏",
    );
}

import { orderLabels as orderNames, recordReview } from "./review";
import { attributeLimit } from "./rations";
import type { Army, Point, World, Faction } from "../core/types";
import { strength } from "../core/world";
import { issueOrder } from "../core/commands";
import { distance, findPath } from "./map";
import {
  canStand,
  destinationReservations,
  pathForArmy,
  FRIENDLY_SEPARATION,
} from "./spacing";
import { updateIntelligence } from "./intelligence";
import balance from "../../data/balance.json";
import { MAX_PLAYER_ARMIES } from "./deployment";
import { armyInitialStrength, routStrengthLine } from "./rally";
import { mergeSupply, splitSupply } from "./economy";
export const attributeKeys = [
  "morale",
  "organization",
  "stamina",
  "food",
  "equipmentReserve",
] as const;
export type AttributeKey = (typeof attributeKeys)[number];
export interface SplitOptions {
  frontName: string;
  rearName: string;
  frontCounts: Record<string, number>;
  frontAttributes: Record<string, number>;
}
export const MERGE_DISTANCE = 6;

export const currentCommand = (a: Army) =>
  a.orders[0]
    ? orderNames[a.orders[0].kind]
    : a.status === "fighting"
      ? "自动交战"
      : "待命";
export function mergeCommandSource(a: Army, b: Army) {
  return a.status === "fighting"
    ? a
    : b.status === "fighting"
      ? b
      : a.orders.length
        ? a
        : b.orders.length
          ? b
          : a;
}
export function attributeRange(
  value: number,
  total: number,
  front: number,
  limit = 100,
) {
  if (front <= 0 || front >= total) return { min: value, max: value };
  return {
    min: Math.max(0, (value * total - limit * (total - front)) / front),
    max: Math.min(limit, (value * total) / front),
  };
}
function controllable(w: World, id: string, side: Faction = "sheng") {
  if (w.phase !== "battle" || w.result)
    throw new Error("仅在尚未结束的战役中分合军团");
  const a = w.armies.find((a) => a.id === id);
  if (!a || a.factionId !== side || !strength(a))
    throw new Error("请选择存活的我方军团");
  if (a.status === "routed") throw new Error("溃散部队须先重新集结，不能分合");
  if (a.ambush && ["preparing", "hidden"].includes(a.ambush.phase))
    throw new Error("请先取消埋伏，再分离或合并军团");
  return a;
}
function validName(w: World, name: string, exclude: string[]) {
  const n = name.trim();
  if (!n || n.length > 24) throw new Error("番号须为1～24个字");
  if (
    w.armies.some((a) => !exclude.includes(a.id) && strength(a) && a.name === n)
  )
    throw new Error("番号与现有军团重复，请重新命名");
  return n;
}
function pathLength(from: Point, path: Point[]) {
  let sum = 0,
    last = from;
  for (const p of path) {
    sum += distance(last, p);
    last = p;
  }
  return sum;
}
function rearPosition(w: World, a: Army): Point {
  // Only nearby rear/side cells connected by a short walk are eligible; never teleport across a river.
  for (const radius of [FRIENDLY_SEPARATION + 0.2, 4.8, 6]) {
    for (const offset of [
      0,
      Math.PI / 6,
      -Math.PI / 6,
      Math.PI / 3,
      -Math.PI / 3,
      Math.PI / 2,
      -Math.PI / 2,
    ]) {
      const angle = a.facing + Math.PI + offset;
      const p = {
        x: a.position.x + Math.cos(angle) * radius,
        y: a.position.y + Math.sin(angle) * radius,
      };
      if (
        !canStand(w, a, p) ||
        w.armies.some(
          (b) =>
            b.factionId !== a.factionId &&
            strength(b) &&
            distance(b.position, p) < FRIENDLY_SEPARATION,
        )
      )
        continue;
      const path = findPath(w.map, a.position, p);
      if (path.length && pathLength(a.position, path) <= 10) return p;
    }
  }
  throw new Error("后方没有可通行的分离空位，请先移到开阔地形");
}
function cooldown(w: World, a: Army) {
  if (!a.charge) return;
  const active = a.charge.phase !== "cooldown";
  a.charge.phase = "cooldown";
  a.charge.readyAt = Math.max(
    a.charge.readyAt,
    active ? w.tick + balance.charge.cooldownTicks : 0,
  );
  a.charge.impactUntil = 0;
}
function log(w: World, side: Faction, text: string) {
  recordReview(w, text);
  w.events.push({ tick: w.tick, text, factionId: side });
  w.events = w.events.slice(-100);
}
export function splitBattleArmy(
  w: World,
  id: string,
  options: SplitOptions,
  side: Faction = "sheng",
): string {
  const a = controllable(w, id, side),
    total = strength(a);
  if (w.armies.length >= 128)
    throw new Error("最多容纳128支军团，无法继续分离");
  if (
    w.armies.filter((a) => a.factionId === side && strength(a)).length >=
    MAX_PLAYER_ARMIES
  )
    throw new Error("我方最多120支军团，须为后续战场保留容量");
  const frontName = validName(w, options.frontName, [id]),
    rearName = validName(w, options.rearName, [id]);
  if (frontName === rearName) throw new Error("前后两队须使用不同番号");
  if (
    Object.keys(options.frontCounts).some(
      (id) => !a.cohorts.some((c) => c.id === id),
    )
  )
    throw new Error("兵员分组已变化，请重新分配");
  const counts = a.cohorts.map((c) => options.frontCounts[c.id]);
  if (
    counts.some(
      (n, i) => !Number.isInteger(n) || n < 0 || n > a.cohorts[i].count,
    )
  )
    throw new Error("前队兵员须为原分组人数范围内的整数");
  const frontCount = counts.reduce((n, c) => n + c, 0),
    rearCount = total - frontCount;
  if (!frontCount || !rearCount) throw new Error("前后两队都至少保留1人");
  const rearAttributes = {} as Record<AttributeKey, number>;
  for (const key of attributeKeys) {
    const limit = attributeLimit(key, w.economy?.rations);
    const f = options.frontAttributes[key],
      r = (a[key] * total - f * frontCount) / rearCount;
    if (
      !Number.isFinite(f) ||
      !Number.isFinite(r) ||
      f < 0 ||
      f > limit ||
      r < -1e-7 ||
      r > limit + 1e-7
    )
      throw new Error("属性分配必须守恒，前后队数值均须在允许范围内");
    rearAttributes[key] = Math.max(0, Math.min(limit, r));
  }
  const position = rearPosition(w, a),
    fraction = frontCount / total;
  let serial = w.nextOrder,
    rearId: string;
  do {
    rearId = `detachment-${++serial}`;
  } while (
    w.armies.some((a) => a.id === rearId) ||
    w.armies.some((a) => a.cohorts.some((c) => c.id.startsWith(rearId + "-")))
  );
  const front = structuredClone(a),
    rear = structuredClone(a);
  front.name = frontName;
  rear.id = rearId;
  delete rear.ambush;
  rear.name = rearName;
  rear.position = position;
  rear.orders = [];
  rear.status = "retreating";
  delete rear.combat;
  front.cohorts = a.cohorts.map((c, i) => {
    const baseline = c.battleStartCount ?? c.count;
    const portion = c.count ? counts[i] / c.count : fraction;
    return {
      ...c,
      count: counts[i],
      battleStartCount: Math.round(baseline * portion),
    };
  });
  rear.cohorts = a.cohorts.map((c, i) => ({
    ...c,
    id: `${rearId}-${i}`,
    count: c.count - counts[i],
    battleStartCount:
      (c.battleStartCount ?? c.count) - front.cohorts[i].battleStartCount!,
  }));
  // Combat range follows the first group, so keep a live group first even for legacy mixed armies.
  for (const army of [front, rear])
    army.cohorts.sort((a, b) => Number(b.count > 0) - Number(a.count > 0));
  const recordedBaseline = a.cohorts.reduce(
    (n, c) => n + (c.battleStartCount ?? c.count),
    0,
  );
  const frontBaseline = front.cohorts.reduce(
    (n, c) => n + (c.battleStartCount ?? c.count),
    0,
  );
  front.initialStrength = Math.max(
    0,
    Math.min(
      a.initialStrength,
      frontBaseline +
        Math.round((a.initialStrength - recordedBaseline) * fraction),
    ),
  );
  rear.initialStrength = a.initialStrength - front.initialStrength;
  front.formationStrength = Math.round(armyInitialStrength(a) * fraction);
  rear.formationStrength = armyInitialStrength(a) - front.formationStrength;
  front.lossCarry = a.lossCarry * fraction;
  rear.lossCarry = a.lossCarry - front.lossCarry;
  if (a.recruitsTotal !== undefined) {
    front.recruitsTotal = Math.round(a.recruitsTotal * fraction);
    rear.recruitsTotal = a.recruitsTotal - front.recruitsTotal;
  }
  for (const key of attributeKeys) {
    front[key] = options.frontAttributes[key];
    rear[key] = rearAttributes[key];
  }
  // Rear guard cannot carry the front's active impact; the front keeps its exact order/tactical state.
  if (rear.skill) rear.skill.until = 0;
  if (rear.charge) {
    rear.charge.phase = "cooldown";
    rear.charge.impactUntil = 0;
  }
  const draft: World = {
    ...w,
    review: [],
    armies: w.armies.map((x) => (x.id === id ? front : x)).concat(rear),
    nextOrder: serial,
  };
  const camp = w.map.facilities.find((f) =>
    w.duel
      ? f.id === (side === "sheng" ? "west" : "city")
      : f.type === "camp" && f.owner === a.factionId,
  );
  const retreat = issueOrder(
    draft,
    side,
    [rearId],
    "retreat",
    camp?.position ?? { x: 24, y: 70 },
  );
  if (!retreat.ok) throw new Error(`后队撤退路线无法建立：${retreat.message}`);
  w.armies = draft.armies;
  w.nextOrder = draft.nextOrder;
  splitSupply(w, front, rear);
  for (const army of w.armies) {
    if (army.rallyBlockedSupportIds?.includes(id))
      army.rallyBlockedSupportIds = [
        ...new Set([...army.rallyBlockedSupportIds, rearId]),
      ];
  }
  updateIntelligence(w);
  log(
    w,
    side,
    `${a.name}分为${frontName}（${frontCount}人，保持${currentCommand(front)}）与${rearName}（${rearCount}人，撤退）。`,
  );
  return rearId;
}
// Movement prefers fast roads. Merging only needs a short passable route,
// even when a unit would normally detour around slow terrain.
function withinMergeReach(w: World, from: Point, to: Point) {
  const path = findPath(w.map, from, to, undefined, "distance");
  return path.length > 0 && pathLength(from, path) <= MERGE_DISTANCE * 2 + 1e-7;
}
export function mergeDistanceText(gap: number) {
  if (
    gap > MERGE_DISTANCE + 1e-7 &&
    gap.toFixed(1) === MERGE_DISTANCE.toFixed(1)
  )
    return gap.toFixed(2) === MERGE_DISTANCE.toFixed(2)
      ? `略超 ${MERGE_DISTANCE} `
      : gap.toFixed(2);
  return gap.toFixed(1);
}
export function assessMerge(w: World, ids: string[], side: Faction = "sheng") {
  try {
    const [a, b] = mergePair(w, ids, side);
    const gap = distance(a.position, b.position);
    if (gap > MERGE_DISTANCE + 1e-7)
      return {
        needsMeeting: true,
        problem: `两军距离${mergeDistanceText(gap)}格，须靠近至${MERGE_DISTANCE}格以内`,
      };
    if (!withinMergeReach(w, a.position, b.position))
      return {
        needsMeeting: true,
        problem: "两军之间地形不连通或需绕行超过 12 格，请先会合后合并",
      };
    return { needsMeeting: false, problem: "" };
  } catch (e) {
    return {
      needsMeeting: false,
      problem: e instanceof Error ? e.message : "无法合并",
    };
  }
}
export function mergeProblem(
  w: World,
  ids: string[],
  side: Faction = "sheng",
): string {
  return assessMerge(w, ids, side).problem;
}
// Opening the planner is distinct from satisfying the final merge conditions.
// A single selection can choose a partner; distant pairs can arrange a meeting.
export function mergeEntryProblem(w: World, ids: string[]): string {
  try {
    if (!ids.length || ids.length > 2 || new Set(ids).size !== ids.length)
      throw new Error("请选择一支军团，或按Shift选择两支不同军团");
    ids.forEach((id) => controllable(w, id));
    return "";
  } catch (e) {
    return e instanceof Error ? e.message : "无法打开合并面板";
  }
}
function mergePair(
  w: World,
  ids: string[],
  side: Faction = "sheng",
): [Army, Army] {
  if (ids.length !== 2 || ids[0] === ids[1])
    throw new Error("请选择两支不同军团进行合并");
  const a = controllable(w, ids[0], side),
    b = controllable(w, ids[1], side);
  const types = new Set(
    [...a.cohorts, ...b.cohorts].filter((c) => c.count).map((c) => c.troopType),
  );
  if (types.size !== 1)
    throw new Error("仅两支同一兵种的军团可以合并（混编军团须先分离）");
  if (a.cohorts.length + b.cohorts.length >= 256)
    throw new Error("合并后的兵员分组超过存档容量，无法合并");
  if (a.lossCarry + b.lossCarry > 128)
    throw new Error("待结算损伤超过上限，无法合并");
  return [a, b];
}
export type MergeRendezvousPlan =
  | { ok: true; destination: Point; path: Point[] }
  | { ok: false; message: string };
export function planMergeRendezvous(
  w: World,
  ids: string[],
  side: Faction = "sheng",
): MergeRendezvousPlan {
  try {
    const [anchor, moving] = mergePair(w, ids, side);
    if (!mergeProblem(w, ids, side))
      return { ok: false, message: "两军已可直接合并，无需重新下令会合" };
    // A legal slot must share the anchor's terrain component. Reject a sealed
    // river once instead of running dozens of full-map failed A* searches.
    if (!findPath(w.map, moving.position, anchor.position).length)
      return { ok: false, message: "没有可达的会合位置：请先打通渡口或山路" };
    const reserved = destinationReservations(w, moving, new Set([anchor.id]));
    const bearing = Math.atan2(
      moving.position.y - anchor.position.y,
      moving.position.x - anchor.position.x,
    );
    const candidates: Point[] = [];
    for (const radius of [4.2, 5.3, FRIENDLY_SEPARATION + 0.3])
      for (let i = 0; i < 16; i++) {
        const angle = bearing + (i * Math.PI) / 8;
        const p = {
          x: anchor.position.x + Math.cos(angle) * radius,
          y: anchor.position.y + Math.sin(angle) * radius,
        };
        if (
          canStand(w, moving, p, new Set(), reserved, true) &&
          reserved.every(
            (q) => distance(p, q) >= balance.movement.destinationSpacing,
          )
        )
          candidates.push(p);
      }
    candidates.sort(
      (a, b) =>
        distance(a, moving.position) - distance(b, moving.position) ||
        a.x - b.x ||
        a.y - b.y,
    );
    for (const destination of candidates) {
      if (!withinMergeReach(w, anchor.position, destination)) continue;
      const path = pathForArmy(w, moving, moving.position, destination);
      if (path.length) return { ok: true, destination, path };
    }
    return {
      ok: false,
      message: "没有可达的会合位置：请先打通渡口/山路，或将锚定军团移至开阔地",
    };
  } catch (e) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : "会合路线无法建立",
    };
  }
}
export function issueMergeRendezvous(
  w: World,
  ids: string[],
  side: Faction = "sheng",
): { ok: boolean; message: string } {
  const plan = planMergeRendezvous(w, ids, side);
  if (!plan.ok) return plan;
  const selected = new Set(ids);
  const draft: World = {
    ...w,
    review: [],
    armies: w.armies.map((a) => (selected.has(a.id) ? structuredClone(a) : a)),
    intelligence: structuredClone(w.intelligence),
    events: [...w.events],
  };
  const hold = issueOrder(draft, side, [ids[0]], "defend");
  if (!hold.ok) return hold;
  // A meeting is an explicit request to approach inside the normal 9-grid
  // formation destination spacing. Actual friendly separation (3.6) still
  // applies. Suppress only this pair's anchor reservation in the draft.
  const held = draft.armies.find((a) => a.id === ids[0])!.orders[0];
  const anchorDestination = held.destination;
  delete held.destination;
  const move = issueOrder(draft, side, [ids[1]], "move", plan.destination);
  held.destination = anchorDestination;
  if (!move.ok) return move;
  const anchor = draft.armies.find((a) => a.id === ids[0])!,
    moving = draft.armies.find((a) => a.id === ids[1])!;
  const destination = moving.orders[0]?.destination;
  if (!destination || distance(anchor.position, destination) > MERGE_DISTANCE)
    return { ok: false, message: "会合站位已变化，请重新选择空闲位置" };
  for (const a of w.armies)
    if (selected.has(a.id)) {
      const updated = draft.armies.find((b) => b.id === a.id)!;
      if (!updated.ambush) delete a.ambush;
      Object.assign(a, updated);
    }
  w.nextOrder = draft.nextOrder;
  const message = `已下令会合：${anchor.name}原地防御，${moving.name}沿路线靠近；继续战局，到位后再次打开合并确认`;
  log(w, side, message);
  return { ok: true, message };
}
export function mergeBattleArmies(
  w: World,
  ids: string[],
  name: string,
  side: Faction = "sheng",
): string {
  const problem = mergeProblem(w, ids, side);
  if (problem) throw new Error(problem);
  const a = w.armies.find((a) => a.id === ids[0])!,
    b = w.armies.find((a) => a.id === ids[1])!;
  const mergedName = validName(w, name, ids),
    n = strength(a),
    m = strength(b);
  const anchor = mergeCommandSource(a, b);
  const donor = anchor;
  const merged = structuredClone(anchor);
  merged.id = a.id;
  merged.name = mergedName;
  merged.orders = structuredClone(donor.orders);
  merged.marchUntil = donor.marchUntil;
  merged.cohorts = structuredClone([...a.cohorts, ...b.cohorts]);
  merged.cohorts.sort((a, b) => Number(b.count > 0) - Number(a.count > 0));
  for (const key of attributeKeys)
    merged[key] = Math.min(
      attributeLimit(key, w.economy?.rations),
      (a[key] * n + b[key] * m) / (n + m),
    );
  merged.initialStrength = a.initialStrength + b.initialStrength;
  merged.formationStrength = armyInitialStrength(a) + armyInitialStrength(b);
  merged.strengthRoutTriggered =
    strength(merged) < routStrengthLine(merged) &&
    !!(a.strengthRoutTriggered || b.strengthRoutTriggered);
  merged.rallyBlockedSupportIds = [
    ...new Set([
      ...(a.rallyBlockedSupportIds ?? []),
      ...(b.rallyBlockedSupportIds ?? []),
    ]),
  ];
  merged.lossCarry = a.lossCarry + b.lossCarry;
  merged.recruitsTotal = (a.recruitsTotal ?? 0) + (b.recruitsTotal ?? 0);
  merged.honors = [...new Set([...a.honors, ...b.honors])];
  merged.history = [
    ...new Map(
      [...a.history, ...b.history].map((h) => [
        JSON.stringify(h),
        structuredClone(h),
      ]),
    ).values(),
  ];
  merged.battlesParticipated = Math.max(
    a.battlesParticipated,
    b.battlesParticipated,
  );
  merged.battlesWon = Math.max(a.battlesWon, b.battlesWon);
  merged.supplied = anchor.supplied;
  merged.status =
    a.status === "fighting" || b.status === "fighting"
      ? "fighting"
      : donor.status;
  // Combining a fresh army into a charge must not give that army a free impact or reset cooldown.
  if (a.supplyPaused || b.supplyPaused) merged.supplyPaused = true;
  const readyAt = Math.max(a.skill?.readyAt ?? 0, b.skill?.readyAt ?? 0);
  if (readyAt) merged.skill = { until: 0, readyAt };
  const charge = [a.charge, b.charge]
    .filter((c): c is NonNullable<Army["charge"]> => !!c)
    .sort((x, y) => y.readyAt - x.readyAt)[0];
  if (charge) {
    merged.charge = structuredClone(charge);
    cooldown(w, merged);
  }
  if (merged.orders[0]?.kind === "charge") merged.orders[0].kind = "attack";
  delete merged.combat;
  delete merged.ambush;
  w.armies = w.armies
    .filter((x) => x.id !== b.id)
    .map((x) => (x.id === a.id ? merged : x));
  mergeSupply(w, merged, b.id);
  for (const army of w.armies) {
    if (army.rallyBlockedSupportIds)
      army.rallyBlockedSupportIds = [
        ...new Set(
          army.rallyBlockedSupportIds.map((id) => (id === b.id ? a.id : id)),
        ),
      ].filter((id) => id !== army.id);
    for (const o of army.orders)
      if (o.targetArmyId === b.id) o.targetArmyId = a.id;
    if (army.combat?.targetArmyId === b.id) {
      army.combat.targetArmyId = a.id;
      army.combat.targetName = mergedName;
    }
  }
  for (const contacts of Object.values(w.intelligence)) {
    const old = contacts[b.id];
    if (old?.current) {
      old.current = false;
      old.destroyed = true;
      old.count = 0;
      old.seenAt = w.tick;
    }
  }
  updateIntelligence(w);
  log(
    w,
    side,
    `${a.name}与${b.name}合为${mergedName}（${n + m}人），${merged.status === "fighting" ? "继续交战" : `保持${currentCommand(merged)}`}。`,
  );
  return merged.id;
}

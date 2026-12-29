import type { Army, Faction, World } from "../core/types";
import { strength } from "../core/world";
import { canStand, FRIENDLY_SEPARATION } from "./spacing";
import { deployHistoricalFriends, marchAssembly } from "../history/cartography";
import { distance } from "./map";
import { updateIntelligence } from "./intelligence";

export const OPENING_LIMIT = 24;
export function formationCount(world: World, side: Faction = "sheng") {
  return world.armies.filter((a) => a.factionId === side && strength(a) > 0)
    .length;
}

// Keep the original strength, experience and provenance of every cohort.
// March objectives and career roll-call both follow the cohort across splits.
function divide(w: World, source: Army) {
  const next = structuredClone(source);
  do {
    next.id = "wing-" + ++w.nextOrder;
    next.name =
      (next.factionId === "sheng" ? "左翼" : "右翼") +
      "第" +
      w.nextOrder +
      "营";
  } while (
    w.armies.some(
      (a) =>
        a.name === next.name ||
        a.id === next.id ||
        a.cohorts.some((c) => c.id.startsWith(next.id + "-")),
    )
  );
  next.orders = [];
  let seen = 0;
  for (const [i, c] of source.cohorts.entries()) {
    const part = next.cohorts[i];
    part.id = next.id + "-" + i;
    const take = Math.floor((seen + c.count) / 2) - Math.floor(seen / 2);
    seen += c.count;
    part.count = part.battleStartCount = take;
    c.count -= take;
    c.battleStartCount = c.count;
  }
  const formation = source.formationStrength ?? source.initialStrength;
  next.formationStrength = Math.round((formation * strength(next)) / seen);
  source.formationStrength = formation - next.formationStrength;
  for (const a of [source, next]) {
    a.cohorts = a.cohorts.filter((c) => c.count);
    a.initialStrength = strength(a);
  }
  next.lossCarry = source.lossCarry /= 2;
  if (source.recruitsTotal) {
    next.recruitsTotal = Math.floor(source.recruitsTotal / 2);
    source.recruitsTotal -= next.recruitsTotal;
  }
  if (!w.longMarch) {
    const scale = w.map.size / 128,
      west = source.factionId === "sheng";
    const { x, y } = source.position;
    let placed = false;
    // Expand from the parent unit, never into a river or the opposite deployment zone.
    for (let ring = 1; !placed && ring <= w.map.size; ring++) {
      const r = ring * FRIENDLY_SEPARATION;
      for (let j = 0; j < 8 * ring; j++) {
        const theta = (Math.PI * j) / (4 * ring);
        const p = { x: x + Math.cos(theta) * r, y: y + Math.sin(theta) * r };
        if (
          p.y < 12 * scale ||
          p.y > 116 * scale ||
          p.x < 1 ||
          p.x > w.map.size - 1 ||
          (west ? p.x > 48 * scale : p.x < 80 * scale) ||
          !canStand(w, next, p)
        )
          continue;
        next.position = p;
        placed = true;
        break;
      }
    }
    if (!placed) throw Error("部署区没有空位，请减少军团或另选地图");
  }
  const index = w.armies.map((a) => a.factionId).lastIndexOf(source.factionId);
  w.armies.splice(index + 1, 0, next);
}

// Reuniting fragments that still share all attributes is lossless. Keep
// different campaign origins and career roster keys separate for settlement.
function reunite(a: Army, b: Army) {
  const groups = new Map<string, Army["cohorts"][number]>();
  for (const c of [...a.cohorts, ...b.cohorts]) {
    const key = JSON.stringify([
      c.careerGroup,
      c.origin,
      c.cityLevy,
      c.troopType,
      c.training,
      c.experience,
      c.equipment,
      c.battleStartExperience,
    ]);
    const old = groups.get(key);
    if (!old) {
      groups.set(key, { ...c });
      continue;
    }
    old.battleStartCount =
      (old.battleStartCount ?? old.count) + (c.battleStartCount ?? c.count);
    old.count += c.count;
    old.engagement += c.engagement;
    if (c.returnees) old.returnees = (old.returnees ?? 0) + c.returnees;
  }
  return [...groups.values()];
}
function combine(w: World, own: Army[]) {
  // Detachments on different banks must never teleport across a crossing.
  for (const b of [...own].reverse()) {
    const a = own
      .filter(
        (a) =>
          a !== b &&
          strength(a) + strength(b) <= 100000 &&
          (a.cohorts.length + b.cohorts.length <= 255 ||
            reunite(a, b).length <= 255) &&
          (!w.longMarch ||
            distance(marchAssembly(w.map, a), marchAssembly(w.map, b)) < 0.01),
      )
      .sort((x, y) => strength(x) - strength(y))[0];
    if (!a) continue;
    const n = strength(a),
      m = strength(b);
    for (const k of [
      "morale",
      "organization",
      "food",
      "stamina",
      "equipmentReserve",
    ] as const)
      a[k] = (a[k] * n + b[k] * m) / (n + m);
    a.cohorts = reunite(a, b);
    a.formationStrength =
      (a.formationStrength ?? a.initialStrength) +
      (b.formationStrength ?? b.initialStrength);
    a.initialStrength = n + m;
    a.lossCarry += b.lossCarry;
    if (b.recruitsTotal)
      a.recruitsTotal = (a.recruitsTotal ?? 0) + b.recruitsTotal;
    w.armies = w.armies.filter((x) => x !== b);
    return;
  }
  throw Error(
    w.longMarch
      ? "不同集结地的部队须分别编队"
      : "合并后会超过单军容量，请先调减人数",
  );
}

// Work on a cheap detached roster. A failed edit cannot alter a saved game,
// the next order ID, or another player's troops.
export function arrangeFormations(world: World, side: Faction, target: number) {
  if (
    world.duel ||
    world.tick ||
    world.result ||
    !["deployment", "camp"].includes(world.phase)
  )
    throw Error("仅可在开战前整编");
  if (
    side !== "sheng" &&
    (world.theater ||
      world.longMarch ||
      !world.training ||
      world.mode !== "training")
  )
    throw Error("只能调整我方军团");
  if (!Number.isInteger(target) || target < 1 || target > OPENING_LIMIT)
    throw Error("开战前可编 1 至 " + OPENING_LIMIT + " 支军团");
  if (target === formationCount(world, side)) return;
  const w = {
    ...world,
    armies: world.armies.map((a) =>
      a.factionId === side ? structuredClone(a) : a,
    ),
  };
  while (true) {
    const own = w.armies.filter((a) => a.factionId === side && strength(a) > 0);
    if (own.length === target) break;
    if (!own.length) throw Error("没有可整编的军团");
    if (own.length > target) {
      combine(w, own);
      continue;
    }
    const largest = own.reduce((best, a) =>
      strength(a) > strength(best) ? a : best,
    );
    if (strength(largest) < 2 || w.armies.length >= 128)
      throw Error("现有兵力或编制不足，无法再分兵");
    divide(w, largest);
  }
  if (w.longMarch) deployHistoricalFriends(w);
  world.armies = w.armies;
  world.nextOrder = w.nextOrder;
}

export function refreshMuster(w: World) {
  const live = new Set(w.armies.map((a) => a.id));
  if (w.economy)
    for (const id of Object.keys(w.economy.routes))
      if (!live.has(id)) delete w.economy.routes[id];
  w.intelligence = { sheng: {}, shuo: {} };
  updateIntelligence(w);
}

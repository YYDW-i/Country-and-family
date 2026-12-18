import type {
  Army,
  Faction,
  IntelContact,
  Observation,
  Point,
  World,
} from "../core/types";
import { strength } from "../core/world";
import { distance, findPath } from "./map";
import { canStand, FRIENDLY_SEPARATION } from "./spacing";

export interface TacticalState {
  objectiveId?: string;
  role: "main" | "flank" | "guard";
  decisionAt: number;
  splitUsed: boolean;
  recovering: boolean;
  ambushUntil: number;
}
type TacticalArmy = Army & { ai?: TacticalState };
export const stateFor = (a: Army, index = 0): TacticalState =>
  ((a as TacticalArmy).ai ??= {
    role: index % 3 === 1 ? "guard" : index % 3 === 2 ? "flank" : "main",
    decisionAt: 0,
    splitUsed: false,
    recovering: false,
    ambushUntil: 0,
  });

export function recordDecision(w: World, a: Army, task: string) {
  w.aiLog.push({ tick: w.tick, armyId: a.id, task });
  w.aiLog = w.aiLog.slice(-200);
}

// Only public locations and previously observed contacts guide the search.
export function trainingObjective(
  rules: NonNullable<World["training"]>,
  view: Observation,
  army: Army,
  index: number,
) {
  const state = stateFor(army, index);
  const location = (id: string) =>
    (
      view.map.facilities.find((f) => f.id === id) ??
      view.map.facilities.find((f) => f.id === rules.target)!
    ).position;
  if (rules.victory !== "annihilate") {
    const defending =
      (rules.victory === "capture") === (army.factionId === "shuo");
    // Screen both crossings while the main force protects the actual objective.
    const id =
      defending && state.role === "flank"
        ? index % 2
          ? "north"
          : "south"
        : rules.target;
    return { position: location(id), defending };
  }
  const lastSeen = view.contacts
    .filter(
      (c) =>
        !c.current &&
        !c.destroyed &&
        view.tick - c.seenAt <= 600 &&
        distance(army.position, c.position) > 8,
    )
    .sort((a, b) => b.seenAt - a.seenAt)[0];
  if (lastSeen) return { position: lastSeen.position, defending: false };
  const route = view.map.customName
    ? view.map.facilities
        .filter(
          (f) =>
            f.owner !== army.factionId ||
            f.id === (army.factionId === "shuo" ? "west" : "city"),
        )
        .map((f) => f.id)
    : [army.factionId === "shuo" ? "west" : "city", "pass", "north", "south"];
  let slot = state.objectiveId ? route.indexOf(state.objectiveId) : -1;
  if (slot < 0) slot = index % route.length;
  if (distance(army.position, location(route[slot])) <= 10)
    slot = (slot + 1) % route.length;
  state.objectiveId = route[slot];
  return { position: location(state.objectiveId), defending: false };
}

function shortPath(w: World, from: Point, to: Point, maximum: number) {
  const path = findPath(w.map, from, to);
  if (!path.length) return false;
  let length = 0,
    last = from;
  for (const p of path) {
    length += distance(last, p);
    last = p;
  }
  return length <= maximum;
}

// A tactical detachment is created beside its parent, never at its destination.
// Plans use observed enemies. Actual formation placement checks both armies.
export function detachForManeuver(
  w: World,
  a: Army,
  visible: IntelContact[],
): Army | null {
  const state = stateFor(a),
    total = strength(a);
  if (
    w.tick < 600 ||
    state.splitUsed ||
    state.role !== "main" ||
    state.recovering ||
    a.status === "fighting" ||
    a.status === "routed" ||
    a.ambush ||
    total < 3000 ||
    w.armies.length >= 128 ||
    w.armies.filter((b) => b.factionId === a.factionId && strength(b)).length >=
      16 ||
    visible.some((c) => distance(c.position, a.position) < 14)
  )
    return null;
  let position: Point | undefined;
  for (const radius of [FRIENDLY_SEPARATION + 0.3, 4.8, 6]) {
    for (const turn of [
      Math.PI / 2,
      -Math.PI / 2,
      Math.PI,
      Math.PI / 4,
      -Math.PI / 4,
    ]) {
      const angle = a.facing + turn,
        candidate = {
          x: a.position.x + Math.cos(angle) * radius,
          y: a.position.y + Math.sin(angle) * radius,
        };
      if (
        canStand(w, a, candidate, new Set(), [a.position]) &&
        shortPath(w, a.position, candidate, 10)
      ) {
        position = candidate;
        break;
      }
    }
    if (position) break;
  }
  if (!position) return null;
  let id: string;
  do {
    id = `ai-detachment-${++w.nextOrder}`;
  } while (
    w.armies.some(
      (b) => b.id === id || b.cohorts.some((c) => c.id.startsWith(id + "-")),
    )
  );
  const rear = structuredClone(a),
    fraction = 0.25;
  rear.id = id;
  rear.name = `${a.name.slice(0, 18)}·机动支队`;
  rear.position = position;
  rear.orders = [];
  rear.status = "idle";
  delete rear.combat;
  if (rear.skill) rear.skill.until = 0;
  delete rear.charge;
  delete rear.ambush;
  (rear as TacticalArmy).ai = {
    ...state,
    role: "flank",
    splitUsed: true,
    decisionAt: 0,
  };
  const originals = structuredClone(a.cohorts);
  a.cohorts = originals.map((c) => {
    const rearCount = Math.floor(c.count * fraction),
      portion = c.count ? rearCount / c.count : fraction;
    return {
      ...c,
      count: c.count - rearCount,
      engagement: c.engagement - Math.round(c.engagement * portion),
      battleStartCount:
        (c.battleStartCount ?? c.count) -
        Math.round((c.battleStartCount ?? c.count) * portion),
    };
  });
  rear.cohorts = originals.map((c, i) => ({
    ...c,
    id: `${id}-${i}`,
    count: c.count - a.cohorts[i].count,
    engagement: c.engagement - a.cohorts[i].engagement,
    battleStartCount:
      (c.battleStartCount ?? c.count) - a.cohorts[i].battleStartCount!,
  }));
  for (const army of [a, rear])
    army.cohorts.sort((x, y) => Number(y.count > 0) - Number(x.count > 0));
  const actualFraction = strength(rear) / total;
  for (const key of [
    "initialStrength",
    "formationStrength",
    "recruitsTotal",
  ] as const) {
    if (a[key] === undefined) continue;
    rear[key] = Math.round(a[key]! * actualFraction);
    a[key] = a[key]! - rear[key]!;
  }
  rear.lossCarry = a.lossCarry * actualFraction;
  a.lossCarry -= rear.lossCarry;
  state.splitUsed = true;
  w.armies.push(rear);
  // A new ID must not bypass the rally system's existing supporter guard.
  for (const b of w.armies)
    if (b.rallyBlockedSupportIds?.includes(a.id))
      b.rallyBlockedSupportIds = [
        ...new Set([...b.rallyBlockedSupportIds, rear.id]),
      ];
  recordDecision(w, a, `分兵机动：${rear.name}，${strength(rear)}人`);
  return rear;
}

export function selectVisibleTarget(a: Army, contacts: IntelContact[]) {
  return [...contacts].sort((x, y) => {
    const score = (c: IntelContact) =>
      distance(c.position, a.position) +
      (c.count === null ? 8 : Math.min(20, c.count / 200));
    return score(x) - score(y) || x.id.localeCompare(y.id);
  })[0];
}

export function nearbyRefuge(w: World, faction: Faction, a: Army) {
  return w.map.facilities
    .filter((f) => f.owner === faction && f.food > 0 && f.type !== "bridge")
    .sort(
      (x, y) =>
        distance(x.position, a.position) - distance(y.position, a.position),
    )
    .find((f) => findPath(w.map, a.position, f.position).length)?.position;
}

export function localWithdrawal(w: World, a: Army, enemy: IntelContact) {
  const away = Math.atan2(
    a.position.y - enemy.position.y,
    a.position.x - enemy.position.x,
  );
  for (const turn of [
    0,
    Math.PI / 4,
    -Math.PI / 4,
    Math.PI / 2,
    -Math.PI / 2,
  ]) {
    const point = {
      x: a.position.x + Math.cos(away + turn) * 10,
      y: a.position.y + Math.sin(away + turn) * 10,
    };
    if (canStand(w, a, point) && shortPath(w, a.position, point, 22))
      return point;
  }
  return undefined;
}

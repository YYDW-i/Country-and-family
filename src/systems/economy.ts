import type { Army, Faction, Point, TroopType, World } from "../core/types";
import { clamp, strength } from "../core/world";
import balance from "../../data/balance.json";
import units from "../../data/units.json";
import { isConcealed } from "./ambush";
import { distance, findPath, terrainAt } from "./map";
import { MAX_PLAYER_ARMIES } from "./deployment";
import { findFreePosition } from "./spacing";
import { routStrengthLine } from "./rally";
import {
  MAX_ROUTE_STEPS,
  MAX_WAYPOINTS,
  supplyPath,
  validPoint,
  withinReach,
} from "./supplyRoutes";

export const COST = {
  convoy: 20,
  fort: 120,
  recruit: 150,
  reorganize: 60,
} as const;
export const INCOME_INTERVAL = 60;
export const CONVOY_INTERVAL = 300;
export const CONVOY_SPEED = 0.3;
export const FORT_RADIUS = 4;
export const FORT_DEFENSE = 1.3;
export const RECRUIT_COUNT = 500;
export const RECRUIT_RADIUS = 8;
export const BUILD_RADIUS = 6;
export const INTERCEPT_RADIUS = 2;
const MAX_FORTS = 64;
const factions = ["sheng", "shuo"] as const;
export interface Convoy {
  id: string;
  armyId: string;
  factionId: Faction;
  position: Point;
  path: Point[];
}
export interface Fort {
  factionId: Faction;
  position: Point;
}
export interface WarEconomy {
  accounts: Record<Faction, { money: number; income: number }>;
  routes: Record<string, Point[]>;
  convoys: Convoy[];
  forts: Fort[];
}

function validateAccounts(accounts: WarEconomy["accounts"]) {
  for (const faction of factions) {
    const a = accounts?.[faction];
    if (
      !a ||
      !Number.isSafeInteger(a.money) ||
      a.money < 0 ||
      !Number.isInteger(a.income) ||
      a.income < 0 ||
      a.income > 999999
    )
      throw new Error("军费或收入无效");
  }
}
export function initEconomy(
  w: World,
  accounts: WarEconomy["accounts"] = {
    sheng: { money: 1000, income: 60 },
    shuo: { money: 1000, income: 60 },
  },
) {
  validateAccounts(accounts);
  w.economy = {
    accounts: { sheng: { ...accounts.sheng }, shuo: { ...accounts.shuo } },
    routes: {},
    convoys: [],
    forts: [],
  };
  for (const a of w.armies) if (strength(a)) updateFoodStatus(w, a);
}

export function validateEconomy(w: World) {
  const e = w.economy;
  if (e === undefined) return;
  if (
    !e ||
    !Array.isArray(e.convoys) ||
    e.convoys.length > 128 ||
    !Array.isArray(e.forts) ||
    e.forts.length > MAX_FORTS * 2 ||
    !e.routes ||
    typeof e.routes !== "object" ||
    Array.isArray(e.routes)
  )
    throw new Error("战场经济数据无效");
  validateAccounts(e.accounts);
  const armies = new Map(w.armies.map((a) => [a.id, a]));
  const ids = new Set<string>(),
    destinations = new Set<string>();
  for (const [id, route] of Object.entries(e.routes)) {
    if (
      !armies.has(id) ||
      !Array.isArray(route) ||
      route.length > MAX_WAYPOINTS ||
      !route.every((p) => validPoint(w.map, p))
    )
      throw new Error("粮道无效");
  }
  for (const c of e.convoys) {
    if (
      !c ||
      typeof c.id !== "string" ||
      !c.id ||
      c.id.length > 128 ||
      ids.has(c.id) ||
      destinations.has(c.armyId) ||
      !factions.includes(c.factionId) ||
      armies.get(c.armyId)?.factionId !== c.factionId ||
      !validPoint(w.map, c.position) ||
      !Array.isArray(c.path) ||
      !c.path.length ||
      c.path.length > MAX_ROUTE_STEPS
    )
      throw new Error("押粮车无效");
    ids.add(c.id);
    destinations.add(c.armyId);
    let previous = c.position;
    for (const p of c.path) {
      if (
        !validPoint(w.map, p) ||
        Math.abs(Math.floor(p.x) - Math.floor(previous.x)) +
          Math.abs(Math.floor(p.y) - Math.floor(previous.y)) >
          1
      )
        throw new Error("押粮车路径无效");
      previous = p;
    }
  }
  const counts = { sheng: 0, shuo: 0 };
  for (const f of e.forts) {
    if (
      !f ||
      !factions.includes(f.factionId) ||
      ++counts[f.factionId] > MAX_FORTS ||
      !validPoint(w.map, f.position)
    )
      throw new Error("工事无效");
  }
  if (
    w.armies.some((a) => strength(a) && a.food === 0 && a.status !== "routed")
  )
    throw new Error("断粮军团状态无效");
}

export function headquarters(w: World, faction: Faction) {
  const id =
    faction === "sheng" ? "west" : w.scenarioId === "lm-wuqi" ? "pass" : "city";
  return w.map.facilities.find((f) => f.id === id && f.owner === faction);
}

export function canAwaitFood(w: World, faction: Faction, army?: Army) {
  const e = w.economy;
  if (!e) return false;
  const account = e.accounts[faction];
  const maySend =
    (account.money >= COST.convoy || account.income > 0) &&
    !!headquarters(w, faction);
  return (army ? [army] : w.armies).some(
    (a) =>
      a.factionId === faction &&
      a.status === "routed" &&
      a.food === 0 &&
      strength(a) &&
      (e.convoys.some((c) => c.armyId === a.id) ||
        // The player can always clear a detour and use the automatic route.
        (maySend && routePreview(w, faction, a.id, []).length > 0)),
  );
}

export function visibleEconomy(w: World, faction: Faction) {
  const e = w.economy;
  if (!e) return { convoys: [] as Convoy[], forts: [] as Fort[] };
  const friends = w.armies.filter(
    (a) => a.factionId === faction && strength(a),
  );
  const visible = (p: Point) => {
    const radius =
      balance.vision.radius * (terrainAt(w.map, p) === "forest" ? 0.75 : 1);
    return friends.some((a) => distance(a.position, p) <= radius);
  };
  const convoys: Convoy[] = [];
  for (const c of e.convoys) {
    if (c.factionId === faction) convoys.push(c);
    else if (
      visible(c.position) &&
      !w.armies.some((a) => a.id === c.armyId && isConcealed(a))
    )
      convoys.push({
        id: c.id,
        factionId: c.factionId,
        position: { ...c.position },
        path: [],
        armyId: "",
      });
  }
  return {
    convoys,
    forts: e.forts.filter(
      (f) => f.factionId === faction || visible(f.position),
    ),
  };
}

const fail = (message: string) => ({ ok: false, message });
function report(w: World, factionId: Faction, text: string) {
  w.events.push({ tick: w.tick, factionId, text });
  if (w.events.length > 100) w.events = w.events.slice(-100);
  return { ok: true, message: text };
}
function activeArmy(w: World, faction: Faction, id: string) {
  if (!w.economy || w.result || w.phase !== "battle") return;
  return w.armies.find(
    (a) => a.id === id && a.factionId === faction && strength(a),
  );
}
function pay(w: World, faction: Faction, cost: number) {
  const account = w.economy?.accounts[faction];
  if (!account || account.money < cost) return false;
  account.money -= cost;
  return true;
}
const noFunds = (cost: number) => fail(`军费不足，需${cost}钱`);
const noArmy = () => fail("请选择战斗中存活的我方军团");
const noBase = () => fail("大本营已失守，请先夺回");
function routeOf(e: WarEconomy, id: string) {
  return Object.hasOwn(e.routes, id) ? e.routes[id] : [];
}
export function routePreview(
  w: World,
  faction: Faction,
  armyId: string,
  points?: Point[],
): Point[] {
  const base = headquarters(w, faction);
  const a = w.armies.find(
    (a) => a.id === armyId && a.factionId === faction && strength(a),
  );
  if (!w.economy || !a || !base) return [];
  return supplyPath(
    w.map,
    base.position,
    points ?? routeOf(w.economy, armyId),
    a.position,
  );
}
export function setSupplyRoute(
  w: World,
  faction: Faction,
  armyId: string,
  points: Point[],
) {
  const a = activeArmy(w, faction, armyId);
  if (!a) return noArmy();
  if (!Array.isArray(points) || points.length > MAX_WAYPOINTS)
    return fail(`粮道最多设置${MAX_WAYPOINTS}个途经点`);
  if (points.length && !routePreview(w, faction, armyId, points).length)
    return fail("粮道不通，请经桥渡、避开山峰并确认大本营仍在我方手中");
  if (points.length)
    w.economy!.routes = {
      ...w.economy!.routes,
      [armyId]: points.map(({ x, y }) => ({ x, y })),
    };
  else delete w.economy!.routes[armyId];
  return report(
    w,
    faction,
    `${a.name}下次发车将${points.length ? "经过指定粮道" : "自动寻路"}。`,
  );
}

export function dispatchConvoy(w: World, faction: Faction, armyId: string) {
  const a = activeArmy(w, faction, armyId),
    e = w.economy;
  if (!a || !e) return noArmy();
  if (!headquarters(w, faction)) return noBase();
  if (a.food >= 100) return fail("军团携粮已满");
  if (e.convoys.some((c) => c.armyId === armyId)) return fail("押粮车已在途中");
  if (e.accounts[faction].money < COST.convoy) return noFunds(COST.convoy);
  const path = routePreview(w, faction, armyId);
  if (!path.length) return fail("粮道无法通行，请重新规划");
  const position = path.shift()!;
  pay(w, faction, COST.convoy);
  e.convoys.push({
    id: `convoy-${++w.nextOrder}`,
    armyId,
    factionId: faction,
    position,
    path,
  });
  return report(
    w,
    faction,
    `大本营向${a.name}派发押粮车，支出${COST.convoy}钱。`,
  );
}

export function updateFoodStatus(w: World, a: Army) {
  a.supplied = a.food > 0;
  if (a.supplied) return;
  if (a.status !== "routed")
    report(w, a.factionId, `${a.name}断粮溃散，需押粮车或友军送粮。`);
  a.status = "routed";
  a.orders = [];
  delete a.ambush;
  delete a.combat;
  if (a.charge) {
    a.charge.phase = "cooldown";
    a.charge.impactUntil = 0;
  }
}
function feed(a: Army, quantity: number) {
  if (a.food === 0 && a.status === "routed") {
    a.status = "idle";
    a.morale = Math.max(a.morale, 50);
    a.organization = Math.max(a.organization, 50);
    if (strength(a) < routStrengthLine(a)) a.strengthRoutTriggered = true;
  }
  a.food = clamp(a.food + quantity);
  a.supplied = true;
}
export function shareFood(
  w: World,
  faction: Faction,
  fromId: string,
  toId: string,
) {
  const from = activeArmy(w, faction, fromId),
    to = activeArmy(w, faction, toId);
  if (!from || !to || from === to) return fail("请选择两支存活的我方军团");
  if (from.status === "routed" || isConcealed(from))
    return fail("溃散或隐蔽部队无法送粮");
  if (from.food <= 10 || to.food >= 100)
    return fail("送粮需留足10点携粮，收粮部队不能满粮");
  if (
    !withinReach(w.map, from.position, to.position, balance.rally.supportRadius)
  )
    return fail("两军须在6格内，且有地面通路");
  const sent = Math.min(
    30,
    from.food - 10,
    ((100 - to.food) * strength(to)) / strength(from),
  );
  from.food -= sent;
  feed(to, (sent * strength(from)) / strength(to));
  return report(
    w,
    faction,
    `${from.name}向${to.name}送粮，后者现有携粮${to.food.toFixed(1)}。`,
  );
}

export function buildFort(
  w: World,
  faction: Faction,
  armyId: string,
  point?: Point,
) {
  const a = activeArmy(w, faction, armyId),
    e = w.economy;
  if (!a || !e) return noArmy();
  if (a.status === "routed" || !a.food || isConcealed(a))
    return fail("溃散、断粮或隐蔽部队不能施工");
  const p = point ?? a.position;
  if (!validPoint(w.map, p) || !withinReach(w.map, a.position, p, BUILD_RADIUS))
    return fail("请在军团6格内可达空地修筑工事");
  const own = e.forts.filter((f) => f.factionId === faction);
  if (own.length >= MAX_FORTS) return fail("本方工事已达上限");
  if (own.some((f) => distance(f.position, p) < 2 * FORT_RADIUS))
    return fail("我方工事之间须相隔至少8格");
  if (!pay(w, faction, COST.fort)) return noFunds(COST.fort);
  e.forts.push({ factionId: faction, position: { x: p.x, y: p.y } });
  return report(
    w,
    faction,
    `${a.name}修筑工事，支出${COST.fort}钱，周围${FORT_RADIUS}格友军防御提高30%。`,
  );
}
export function fortDefense(w: World, a: Army) {
  return w.economy?.forts.some(
    (f) =>
      f.factionId === a.factionId &&
      distance(f.position, a.position) <= FORT_RADIUS,
  )
    ? FORT_DEFENSE
    : 1;
}

export function reorganize(w: World, faction: Faction, armyId: string) {
  const a = activeArmy(w, faction, armyId);
  if (!a) return noArmy();
  if (!a.food) return fail("断粮须先由押粮车或友军送粮");
  if (a.status === "fighting" || isConcealed(a))
    return fail("请先脱离交战或取消隐蔽");
  if (
    a.status !== "routed" &&
    a.morale === 100 &&
    a.organization === 100 &&
    a.stamina === 100
  )
    return fail("状态已满，无须重整");
  if (!pay(w, faction, COST.reorganize)) return noFunds(COST.reorganize);
  a.morale = a.stamina = a.organization = 100;
  if (a.status === "routed") {
    a.status = "idle";
    if (strength(a) < routStrengthLine(a)) a.strengthRoutTriggered = true;
  }
  return report(
    w,
    faction,
    `${a.name}重整完毕，支出${COST.reorganize}钱，士气、体力与组织已恢复。`,
  );
}

export const RECRUIT_TYPES: TroopType[] = [
  "lightInfantry",
  "heavyInfantry",
  "spearmen",
  "archers",
  "lightCavalry",
  "heavyCavalry",
];
function newGroup(id: string, troopType: TroopType, origin?: string) {
  return {
    id,
    troopType,
    ...(origin ? { origin } : {}),
    count: RECRUIT_COUNT,
    training: 30,
    experience: 0,
    equipment: 65,
    engagement: 0,
    battleStartCount: RECRUIT_COUNT,
    battleStartExperience: 0,
  };
}

// Historical campaigns keep their original formation names and cohort origins.
export function recruit(w: World, faction: Faction, armyId: string) {
  const a = activeArmy(w, faction, armyId);
  if (!a) return noArmy();
  const base = headquarters(w, faction);
  if (!base) return noBase();
  if (!w.longMarch) return fail("请在大本营选择兵种新募军团");
  if (a.status === "routed" || a.status === "fighting" || isConcealed(a))
    return fail("须先解除溃散、交战或隐蔽");
  if (!withinReach(w.map, a.position, base.position, RECRUIT_RADIUS))
    return fail("请回到大本营8格内补员");
  if (a.cohorts.length >= 255 || strength(a) + RECRUIT_COUNT > 100000)
    return fail("本军团已无足够兵员容量");
  const original = a.cohorts.find((c) => c.count > 0)!;
  if (!pay(w, faction, COST.recruit)) return noFunds(COST.recruit);
  const group = newGroup(
    `levy-${++w.nextOrder}`,
    original.troopType,
    original.origin,
  );
  a.cohorts.push(group);
  a.formationStrength =
    (a.formationStrength ?? a.initialStrength) + group.count;
  a.initialStrength += group.count;
  a.recruitsTotal = (a.recruitsTotal ?? 0) + group.count;
  return report(
    w,
    faction,
    `大本营为${a.name}招募${group.count}人，支出${COST.recruit}钱。`,
  );
}

export function raiseArmy(
  w: World,
  faction: Faction,
  type: TroopType,
): { ok: boolean; message: string; id?: string } {
  if (!w.economy || w.result || w.phase !== "battle")
    return fail("仅战斗中可在大本营招兵");
  if (w.longMarch || !RECRUIT_TYPES.includes(type))
    return fail("本战局不开放该兵种新编");
  const base = headquarters(w, faction);
  if (!base) return noBase();
  if (
    w.armies.length >= 128 ||
    w.armies.filter((a) => a.factionId === faction && strength(a)).length >=
      MAX_PLAYER_ARMIES
  )
    return fail("军团数量已达上限");
  if (w.economy.accounts[faction].money < COST.recruit)
    return noFunds(COST.recruit);
  let serial = w.nextOrder,
    id: string;
  do {
    id = `levy-${++serial}`;
  } while (
    w.armies.some(
      (a) => a.id === id || a.cohorts.some((c) => c.id === id + "-0"),
    )
  );
  const a: Army = {
    id,
    name: `${faction === "sheng" ? "晟" : "朔"}·${units[type].name}${serial}营`,
    factionId: faction,
    position: { ...base.position },
    facing: faction === "sheng" ? 0 : Math.PI,
    cohorts: [newGroup(id + "-0", type)],
    recruitsTotal: RECRUIT_COUNT,
    initialStrength: RECRUIT_COUNT,
    formationStrength: RECRUIT_COUNT,
    morale: 75,
    organization: 75,
    stamina: 100,
    food: 100,
    equipmentReserve: 65,
    status: "idle",
    orders: [],
    battlesParticipated: 0,
    battlesWon: 0,
    history: [],
    lossCarry: 0,
    supplied: true,
    honors: [],
    founded: `战中招募 · 第${w.tick}刻`,
  };
  const position = findFreePosition(w, a, base.position);
  if (!position || !withinReach(w.map, base.position, position, RECRUIT_RADIUS))
    return fail("大本营附近没有展开空间，请移开驻军");
  a.position = position;
  pay(w, faction, COST.recruit);
  w.nextOrder = serial;
  w.armies.push(a);
  return {
    ...report(
      w,
      faction,
      `大本营新编${a.name}，招募${RECRUIT_COUNT}人，支出${COST.recruit}钱。`,
    ),
    id,
  };
}

// The cart follows every assigned waypoint. Only when it reaches the last known
// position do we search again for an army that has moved during the journey.
function advanceCart(w: World, c: Convoy, target: Army) {
  let remaining = CONVOY_SPEED;
  while (remaining > 0 && c.path.length) {
    const next = c.path[0],
      d = distance(c.position, next);
    if (d <= remaining + 1e-8) {
      c.position = c.path.shift()!;
      remaining -= d;
    } else {
      c.position = {
        x: c.position.x + ((next.x - c.position.x) * remaining) / d,
        y: c.position.y + ((next.y - c.position.y) * remaining) / d,
      };
      remaining = 0;
    }
  }
  const raider = w.armies.find(
    (a) =>
      a.factionId !== c.factionId &&
      a.status !== "routed" &&
      a.food > 0 &&
      !isConcealed(a) &&
      strength(a) &&
      distance(a.position, c.position) <= INTERCEPT_RADIUS &&
      withinReach(w.map, a.position, c.position, INTERCEPT_RADIUS),
  );
  if (raider) {
    feed(raider, 100);
    report(w, raider.factionId, `${raider.name}截获敌方押粮车，携粮补满。`);
    report(
      w,
      c.factionId,
      `运往${target.name}的押粮车被劫，请改道或派军护送。`,
    );
    return false;
  }
  if (c.path.length) return true;
  if (
    distance(c.position, target.position) > CONVOY_SPEED ||
    Math.abs(Math.floor(c.position.x) - Math.floor(target.position.x)) +
      Math.abs(Math.floor(c.position.y) - Math.floor(target.position.y)) >
      1
  ) {
    c.path = findPath(w.map, c.position, target.position);
    if (c.path.length && c.path.length <= MAX_ROUTE_STEPS) return true;
    report(w, c.factionId, `${target.name}移动后粮道中断，押粮车未能送达。`);
    return false;
  }
  feed(target, 100);
  report(w, c.factionId, `押粮车抵达${target.name}，携粮补满。`);
  return false;
}

// All purchases, including those made by the AI, go through the same commands.
// Keep one dispatch in reserve for each living formation before optional spending.
function spendForAI(w: World) {
  const faction = "shuo",
    e = w.economy!;
  const own = w.armies.filter((a) => a.factionId === faction && strength(a));
  if (!own.length) return;
  const reserve = own.length * COST.convoy,
    account = e.accounts[faction];
  for (const a of own) {
    if (a.food === 0) {
      const donors = own.filter(
        (b) =>
          b.food > 40 &&
          distance(a.position, b.position) <= balance.rally.supportRadius,
      );
      donors
        .sort((x, y) => y.food - x.food)
        .some((b) => shareFood(w, faction, b.id, a.id).ok);
    }
    if (
      a.food > 0 &&
      (a.status === "routed" ||
        a.morale < 30 ||
        a.organization < 35 ||
        a.stamina < 35) &&
      account.money >= reserve + COST.reorganize
    )
      reorganize(w, faction, a.id);
  }
  if (w.tick % CONVOY_INTERVAL !== 0) return;
  if (account.money >= reserve + COST.fort) {
    const guards = own.filter(
      (a) =>
        a.status === "defending" ||
        a.status === "fighting" ||
        a.ai?.role === "guard",
    );
    guards.some((a) => buildFort(w, faction, a.id).ok);
  }
  if (
    w.tick % (CONVOY_INTERVAL * 2) === 0 &&
    account.money >= reserve + COST.recruit + COST.convoy
  ) {
    if (w.longMarch) own.some((a) => recruit(w, faction, a.id).ok);
    else if (own.length < 16)
      raiseArmy(w, faction, RECRUIT_TYPES[own.length % RECRUIT_TYPES.length]);
  }
}

export function updateEconomy(w: World) {
  const e = w.economy;
  if (!e || w.phase !== "battle" || w.result || !w.tick) return;
  if (e.convoys.length) {
    const byId = new Map(w.armies.map((a) => [a.id, a]));
    e.convoys = e.convoys.filter((c) => {
      const target = byId.get(c.armyId);
      return target && strength(target) && advanceCart(w, c, target);
    });
  }
  if (w.tick % INCOME_INTERVAL === 0) {
    for (const faction of factions) {
      const account = e.accounts[faction];
      account.money = Math.min(
        Number.MAX_SAFE_INTEGER,
        account.money + account.income,
      );
    }
  }
  if (w.tick % CONVOY_INTERVAL === 0) {
    for (const faction of factions) {
      if (!headquarters(w, faction)) continue;
      const recipients = w.armies
        .filter((a) => a.factionId === faction && strength(a) && a.food < 100)
        .sort((a, b) => a.food - b.food || a.id.localeCompare(b.id));
      for (const a of recipients) {
        if (e.accounts[faction].money < COST.convoy) break;
        dispatchConvoy(w, faction, a.id);
      }
    }
  }
  if (w.tick % INCOME_INTERVAL === 0) spendForAI(w);
}

export function splitSupply(w: World, front: Army, rear: Army) {
  const e = w.economy;
  if (!e) return;
  const route = routeOf(e, front.id);
  if (route.length) e.routes[rear.id] = structuredClone(route);
  updateFoodStatus(w, front);
  updateFoodStatus(w, rear);
}
export function mergeSupply(w: World, merged: Army, removedId: string) {
  const e = w.economy;
  if (!e) return;
  if (!routeOf(e, merged.id).length && routeOf(e, removedId).length)
    e.routes = { ...e.routes, [merged.id]: routeOf(e, removedId) };
  delete e.routes[removedId];
  const incoming = e.convoys.find((c) => c.armyId === removedId);
  if (incoming) {
    // If both formations already had carts on the road, recall the redundant
    // one without creating a second shipment or refunding spent money.
    if (e.convoys.some((c) => c.armyId === merged.id))
      e.convoys = e.convoys.filter((c) => c !== incoming);
    else incoming.armyId = merged.id;
  }
  updateFoodStatus(w, merged);
}

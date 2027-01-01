import { banner } from "../core/identity";
import { recordReview } from "./review";
import {
  convoyQuote,
  DEFAULT_RATIONS,
  days,
  validRations,
  type RationRules,
} from "./rations";
import {
  baseSite,
  initSites,
  recruitingBases,
  newBases,
  validCenter,
  updateForts,
  FORT_BUILD_TICKS,
  FORT_HP,
  HQ_HP,
  type Fort,
} from "./structures";
export {
  FORT_BUILD_TICKS,
  FORT_HP,
  FORT_DEFENSE,
  HQ_HP,
  fortDefense,
  type Fort,
} from "./structures";
import type { Army, Faction, Point, TroopType, World } from "../core/types";
import { clamp, strength } from "../core/world";
import balance from "../../data/balance.json";
import units from "../../data/units.json";
import { isConcealed } from "./ambush";
import { distance, findPath, terrainAt } from "./map";
import { MAX_PLAYER_ARMIES } from "./deployment";
import { findFreePosition } from "./spacing";
import { routStrengthLine, returneeCount } from "./rally";
import {
  reserve,
  battlePool,
  service,
  battleBudget,
} from "../kingdoms/register";
export { returneeCount };
import {
  MAX_ROUTE_STEPS,
  MAX_WAYPOINTS,
  supplyPath,
  validPoint,
  withinReach,
} from "./supplyRoutes";

export const COST = {
  fort: 120,
  recruit: 150,
  reorganize: 60,
} as const;
export const INCOME_INTERVAL = 60;
export const CONVOY_INTERVAL = 480;
export function deliveryInterval(r: RationRules) {
  return Math.min(CONVOY_INTERVAL, Math.round(r.load * 1440));
}
export const MAX_IN_TRANSIT = 8;

export const CONVOY_SPEED = 0.22;
export const RECRUIT_COUNT = 500;
export const RECRUIT_RADIUS = 8;
export type Recruitment = "standard" | "routed";
const multiplier = (mode?: Recruitment) => (mode === "routed" ? 5 : 1);
export const recruitCost = (count: number, mode?: Recruitment) =>
  Math.ceil((count * COST.recruit) / RECRUIT_COUNT) * multiplier(mode);
export const maxRecruitCount = (
  money: number,
  capacity = 100000,
  mode?: Recruitment,
) =>
  Math.max(
    0,
    Math.min(
      capacity,
      100000,
      Math.floor(
        (Math.floor(money / multiplier(mode)) * RECRUIT_COUNT) / COST.recruit,
      ),
    ),
  );
const validCount = (count: number) =>
  Number.isInteger(count) && count >= 1 && count <= 100000;
export const INTERCEPT_RADIUS = 2;
const MAX_FORTS = 64;
const factions = ["sheng", "shuo"] as const;
export interface Convoy {
  cargo: number;
  id: string;
  armyId: string;
  factionId: Faction;
  position: Point;
  path: Point[];
}
export interface WarEconomy {
  recruitment?: Recruitment;
  /** Provincial forces carry their entire supply for the sortie. */
  regroupOnly?: true;
  rations: RationRules;
  bases: ReturnType<typeof newBases>;
  accounts: Record<Faction, { money: number; income: number }>;
  routes: Record<string, Point[]>;
  convoys: Convoy[];
  forts: Fort[];
}
export const defaultAccounts = () => ({
  sheng: { money: 1000, income: 60 },
  shuo: { money: 1000, income: 60 },
});

export function openingAccounts(w?: World) {
  return (
    w?.training?.opening ??
    w?.longMarch?.opening ??
    w?.economy?.accounts ??
    defaultAccounts()
  );
}

// Copy both ways. Spending and captured income must never rewrite a restart.
export function configureOpening(
  w: World,
  accounts: WarEconomy["accounts"],
  rations: RationRules,
  recruitment: Recruitment,
) {
  const scenario = w.training ?? w.longMarch;
  if (
    !scenario ||
    w.tick ||
    w.result ||
    w.duel ||
    (w.training ? w.phase !== "camp" : w.longMarch?.completed.length)
  )
    throw new Error("只能在新战局开始前设置军费");
  if (w.theater) {
    const locked = openingAccounts(w).shuo;
    const rules = w.economy?.rations ?? DEFAULT_RATIONS;
    if (
      accounts.shuo.money !== locked.money ||
      accounts.shuo.income !== locked.income ||
      rations.capacity !== rules.capacity ||
      rations.load !== rules.load ||
      rations.price !== rules.price
    )
      throw Error("三国战役中敌方军费与通用粮制由天下图决定");
  }
  if (w.theater && !w.theater.legacy)
    for (const side of factions) {
      const cap = battleBudget(w.theater, side);
      if (
        accounts[side].money > cap.money ||
        accounts[side].income > cap.income
      )
        throw Error("军费超出国家预算");
    }
  initEconomy(w, accounts, rations, recruitment);
  scenario.opening = structuredClone(accounts);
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
      a.income > 1999998 ||
      a.income +
        (accounts[faction === "sheng" ? "shuo" : "sheng"]?.income ?? 0) >
        1999998
    )
      throw new Error("军费或收入无效");
  }
}
export function initEconomy(
  w: World,
  accounts: WarEconomy["accounts"] = openingAccounts(w),
  rations: RationRules = w.economy?.rations ?? DEFAULT_RATIONS,
  recruitment: Recruitment = w.economy?.recruitment ?? "standard",
) {
  validateAccounts(accounts);
  if (recruitment !== "standard" && recruitment !== "routed")
    throw new Error("补员规则无效");
  if (!validRations(rations)) throw new Error("粮草设置无效");
  convertFood(w, w.economy?.rations.capacity ?? 100, rations.capacity);
  w.economy = {
    recruitment,
    rations: { ...rations },
    bases: newBases(),
    accounts: { sheng: { ...accounts.sheng }, shuo: { ...accounts.shuo } },
    routes: {},
    convoys: [],
    forts: [],
  };
  initSites(w);
  for (const a of w.armies) if (strength(a)) updateFoodStatus(w, a);
}

function convertFood(w: World, from: number, to: number) {
  for (const a of w.armies) a.food = (a.food / from) * to;
  for (const contacts of Object.values(w.intelligence))
    for (const c of Object.values(contacts))
      if (c.food !== undefined) c.food = (c.food / from) * to;
}

export function validateEconomy(w: World) {
  const e = w.economy;
  if (e === undefined) return;
  if (
    !e ||
    !Array.isArray(e.convoys) ||
    e.convoys.length > MAX_IN_TRANSIT * 128 ||
    !Array.isArray(e.forts) ||
    e.forts.length > MAX_FORTS * 2 ||
    !e.routes ||
    typeof e.routes !== "object" ||
    Array.isArray(e.routes)
  )
    throw new Error("战场经济数据无效");
  validateAccounts(e.accounts);
  if (w.training?.opening) validateAccounts(w.training.opening);
  if (w.longMarch?.opening) validateAccounts(w.longMarch.opening);
  if (
    e.recruitment !== undefined &&
    e.recruitment !== "standard" &&
    e.recruitment !== "routed"
  )
    throw new Error("补员规则无效");
  if (e.rations === undefined) {
    // Pre-2.6 stores were percentages and carts carried 30,000 person-points.
    e.rations = { ...DEFAULT_RATIONS };
    convertFood(w, 100, e.rations.capacity);
    for (const c of e.convoys) if (c) c.cargo = 300 * e.rations.capacity;
  }
  if (!validRations(e.rations)) throw new Error("粮草设置无效");
  // Economy saves through 2.4 had instant circular forts and no base health.
  if (e.bases === undefined) {
    e.bases = newBases();
    for (const f of e.forts)
      if (
        f &&
        f.angle === undefined &&
        f.progress === undefined &&
        f.hp === undefined
      )
        Object.assign(f, { angle: 0, progress: FORT_BUILD_TICKS, hp: FORT_HP });
  }
  for (const faction of factions) {
    const b = e.bases?.[faction];
    if (
      !b ||
      !Number.isInteger(b.hp) ||
      b.hp < 0 ||
      b.hp > HQ_HP ||
      !Number.isInteger(b.capturedIncome) ||
      b.capturedIncome < 0 ||
      b.capturedIncome > 1999998
    )
      throw new Error("大本营数据无效");
  }
  const armies = new Map(w.armies.map((a) => [a.id, a]));
  const ids = new Set<string>(),
    destinations = new Map<string, number>();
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
      !Number.isFinite(c.cargo) ||
      c.cargo <= 0 ||
      c.cargo > 30 * 128 * 100000 ||
      typeof c.id !== "string" ||
      !c.id ||
      c.id.length > 128 ||
      ids.has(c.id) ||
      (destinations.get(c.armyId) ?? 0) >= MAX_IN_TRANSIT ||
      !factions.includes(c.factionId) ||
      armies.get(c.armyId)?.factionId !== c.factionId ||
      !validPoint(w.map, c.position) ||
      !Array.isArray(c.path) ||
      !c.path.length ||
      c.path.length > MAX_ROUTE_STEPS
    )
      throw new Error("押粮车无效");
    ids.add(c.id);
    destinations.set(c.armyId, (destinations.get(c.armyId) ?? 0) + 1);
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
      !validCenter(w, f.position) ||
      !Number.isFinite(f.angle) ||
      Math.abs(f.angle) > Math.PI ||
      !Number.isInteger(f.hp) ||
      f.hp <= 0 ||
      f.hp > FORT_HP ||
      !Number.isInteger(f.progress) ||
      f.progress < 0 ||
      f.progress > FORT_BUILD_TICKS
    )
      throw new Error("工事无效");
  }
  if (
    w.armies.some((a) => strength(a) && a.food === 0 && a.status !== "routed")
  )
    throw new Error("断粮军团状态无效");
}

export function headquarters(w: World, faction: Faction) {
  const site = baseSite(w, faction);
  return site?.owner === faction ? site : undefined;
}

export function canAwaitFood(w: World, faction: Faction, army?: Army) {
  const e = w.economy;
  if (!e || e.regroupOnly) return false;
  const account = e.accounts[faction];
  const maySend = !!headquarters(w, faction);
  return (army ? [army] : w.armies).some(
    (a) =>
      a.factionId === faction &&
      a.status === "routed" &&
      a.food === 0 &&
      strength(a) &&
      (e.convoys.some((c) => c.armyId === a.id) ||
        // The player can always clear a detour and use the automatic route.
        (maySend &&
          (account.income > 0 ||
            account.money >= convoyQuote(strength(a), e.rations).cost) &&
          routePreview(w, faction, a.id, []).length > 0)),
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
        cargo: 0,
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
function report(w: World, factionId: Faction, text: string, manual = false) {
  if (factionId === "sheng" && manual) recordReview(w, text);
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
  const a = w.armies.find(
    (a) => a.id === armyId && a.factionId === faction && strength(a),
  );
  if (!w.economy || !a) return [];
  const via = points ?? routeOf(w.economy, armyId);
  const base = headquarters(w, faction);
  return base ? supplyPath(w.map, base.position, via, a.position) : [];
}
export function toggleSupply(w: World, faction: Faction, id: string) {
  const a = activeArmy(w, faction, id);
  if (!a) return noArmy();
  a.supplyPaused = !a.supplyPaused;
  return report(
    w,
    faction,
    a.name +
      (a.supplyPaused ? "已断粮停运，已发车辆继续前行。" : "已恢复发车。"),
    true,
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
    true,
  );
}

export function dispatchConvoy(
  w: World,
  faction: Faction,
  armyId: string,
  automatic = false,
) {
  const a = activeArmy(w, faction, armyId),
    e = w.economy;
  if (e?.regroupOnly) return fail("本役随军携粮，军费仅供收拢溃兵");
  if (!a || !e) return noArmy();
  if (a.supplyPaused) return fail("本军已暂停发车，请恢复供粮");
  if (!headquarters(w, faction)) return noBase();
  if (a.food >= e.rations.capacity) return fail("军团携粮已满");
  const inbound = e.convoys.filter(
    (c) => c.armyId === armyId && c.factionId === faction,
  );
  if (inbound.length && (!automatic || inbound.length >= MAX_IN_TRANSIT))
    return fail("押粮车已在途中");
  const due = inbound.reduce((n, c) => n + c.cargo, 0) / strength(a);
  if (
    inbound.length &&
    a.food + due >
      Math.max(e.rations.capacity - e.rations.load, e.rations.capacity * 0.3) +
        1e-9
  )
    return fail("已有足够粮草在途");
  const { cargo, cost } = convoyQuote(strength(a), e.rations);
  if (e.accounts[faction].money < cost) return noFunds(cost);
  const path = routePreview(w, faction, armyId);
  if (!path.length) return fail("粮道无法通行，请重新规划");
  const position = path.shift()!;
  pay(w, faction, cost);
  e.convoys.push({
    cargo,
    id: `convoy-${++w.nextOrder}`,
    armyId,
    factionId: faction,
    position,
    path,
  });
  return report(
    w,
    faction,
    `大本营向${a.name}派发押粮车，装载${cargo}人日，支出${cost}钱。`,
    !automatic,
  );
}

export function updateFoodStatus(w: World, a: Army) {
  a.supplied = a.food > 0;
  if (a.supplied) return;
  const broken = a.status !== "routed";
  if (broken) report(w, a.factionId, `${a.name}断粮溃散，需押粮车或友军送粮。`);
  a.autoResting = false;
  a.status = "routed";
  if (broken) recordReview(w, a.name + "断粮溃散", "event");
  a.orders = [];
  delete a.ambush;
  delete a.combat;
  if (a.charge) {
    a.charge.phase = "cooldown";
    a.charge.impactUntil = 0;
  }
}
function feed(a: Army, quantity: number, capacity: number) {
  const before = a.food;
  if (a.food === 0 && a.status === "routed") {
    a.status = "idle";
    a.morale = Math.max(a.morale, 15);
    a.organization = Math.max(a.organization, 15);
    if (strength(a) < routStrengthLine(a)) a.strengthRoutTriggered = true;
  }
  a.food = clamp(a.food + quantity, 0, capacity);
  a.supplied = true;
  return days(a.food - before);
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
  const { capacity } = w.economy!.rations;
  if (from.food <= capacity * 0.1 || to.food >= capacity)
    return fail("送粮需留足一成携粮，收粮部队不能满粮");
  if (
    !withinReach(w.map, from.position, to.position, balance.rally.supportRadius)
  )
    return fail("两军须在6格内，且有地面通路");
  const sent = Math.min(
    capacity * 0.3,
    from.food - capacity * 0.1,
    ((capacity - to.food) * strength(to)) / strength(from),
  );
  from.food -= sent;
  feed(to, (sent * strength(from)) / strength(to), capacity);
  return report(
    w,
    faction,
    `${from.name}向${to.name}送粮，后者现有携粮${days(to.food)}。`,
    true,
  );
}

// World battles always permit field works. The recruitment restriction
// remains in force for levies and paid reorganization in every theater.
export const allowsForts = (w: World) =>
  !!w.economy && (w.economy.recruitment !== "routed" || !!w.theater);

export function buildFort(w: World, faction: Faction, p: Point, angle = 0) {
  const e = w.economy;
  if (!e || w.result || w.phase !== "battle") return fail("仅战斗中可以筑垒");
  if (!allowsForts(w)) return fail("本局军费仅可购粮或收拢溃兵");
  if (
    !validCenter(w, p) ||
    !Number.isFinite(angle) ||
    Math.abs(angle) > Math.PI
  )
    return fail("请在地图范围内选择工事中心和方向");
  const own = e.forts.filter((f) => f.factionId === faction);
  if (own.length >= MAX_FORTS) return fail("本方工事已达上限");
  if (own.some((f) => distance(f.position, p) < 1))
    return fail("该处已有我方工事");
  if (!pay(w, faction, COST.fort)) return noFunds(COST.fort);
  e.forts.push({
    factionId: faction,
    position: { x: p.x, y: p.y },
    angle,
    hp: FORT_HP,
    progress: 0,
  });
  return report(
    w,
    faction,
    `工事开工，支出${COST.fort}钱，预计${FORT_BUILD_TICKS}游戏分钟完工。`,
    true,
  );
}

export function reorganize(w: World, faction: Faction, armyId: string) {
  if (w.economy?.recruitment === "routed")
    return fail(
      w.theater ? "本局不能花费军费重整" : "本局军费仅可购粮或收拢溃兵",
    );
  const a = activeArmy(w, faction, armyId);
  if (!a) return noArmy();
  if (!a.food) return fail("断粮须先由押粮车或友军送粮");
  if (a.status === "fighting" || isConcealed(a))
    return fail("请先脱离交战或取消隐蔽");
  if (
    a.status !== "routed" &&
    a.morale >= 100 &&
    a.organization === 100 &&
    a.stamina === 100
  )
    return fail("状态已满，无须重整");
  if (!pay(w, faction, COST.reorganize)) return noFunds(COST.reorganize);
  a.morale = Math.max(a.morale, 100);
  a.stamina = a.organization = 100;
  if (a.status === "routed") {
    a.status = "idle";
    if (strength(a) < routStrengthLine(a)) a.strengthRoutTriggered = true;
  }
  return report(
    w,
    faction,
    `${a.name}重整完毕，支出${COST.reorganize}钱，士气、体力与组织已恢复。`,
    true,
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
function newGroup(
  id: string,
  troopType: TroopType,
  count: number,
  origin?: string,
) {
  return {
    id,
    troopType,
    ...(origin ? { origin } : {}),
    count,
    training: 30,
    experience: 0,
    equipment: 65,
    engagement: 0,
    battleStartCount: count,
    battleStartExperience: 0,
  };
}

// Historical campaigns keep their original formation names and cohort origins.
export function recruit(
  w: World,
  faction: Faction,
  armyId: string,
  count = RECRUIT_COUNT,
) {
  if (w.economy?.recruitment === "routed") return fail("本局只能收拢归营溃兵");
  const a = activeArmy(w, faction, armyId);
  if (!a) return noArmy();
  if (!validCount(count)) return fail("人数须为1至100000之间的整数");
  const cost = recruitCost(count);
  const base = headquarters(w, faction);
  if (!base) return noBase();
  if (!w.longMarch) return fail("请在大本营选择兵种新募军团");
  if (a.status === "routed" || a.status === "fighting" || isConcealed(a))
    return fail("须先解除溃散、交战或隐蔽");
  if (!withinReach(w.map, a.position, base.position, RECRUIT_RADIUS))
    return fail("请回到大本营8格内补员");
  if (a.cohorts.length >= 255 || strength(a) + count > 100000)
    return fail("本军团已无足够兵员容量");
  const original = a.cohorts.find((c) => c.count > 0)!;
  if (!pay(w, faction, cost)) return noFunds(cost);
  const group = newGroup(
    `levy-${++w.nextOrder}`,
    original.troopType,
    count,
    original.origin,
  );
  a.food *= strength(a) / (strength(a) + count);
  a.cohorts.push(group);
  a.formationStrength =
    (a.formationStrength ?? a.initialStrength) + group.count;
  a.initialStrength += group.count;
  a.recruitsTotal = (a.recruitsTotal ?? 0) + group.count;
  return report(
    w,
    faction,
    `大本营为${a.name}招募${group.count}人，支出${cost}钱。`,
    true,
  );
}

export function raiseArmy(
  w: World,
  faction: Faction,
  type: TroopType,
  count = RECRUIT_COUNT,
  siteId?: string,
): { ok: boolean; message: string; id?: string } {
  if (!w.economy || w.result || w.phase !== "battle")
    return fail("仅战斗中可在大本营招兵");
  if (w.economy.recruitment === "routed") return fail("本局只能收拢归营溃兵");
  if (w.longMarch || !RECRUIT_TYPES.includes(type))
    return fail("本战局不开放该兵种新编");
  const civilian = faction === "sheng" && w.theater?.defending;
  if (count > reserve(w, faction))
    return fail(
      civilian
        ? "本城本季可征民额不足，战损不返还征额"
        : "本国可调兵力不足，请先在天下图征兵或调防",
    );
  if (!validCount(count)) return fail("人数须为1至100000之间的整数");
  const cost = recruitCost(count);
  const base = siteId
    ? recruitingBases(w, faction).find((f) => f.id === siteId)
    : (headquarters(w, faction) ?? recruitingBases(w, faction)[0]);
  if (!base) return noBase();
  if (
    w.armies.length >= 128 ||
    w.armies.filter((a) => a.factionId === faction && strength(a)).length >=
      MAX_PLAYER_ARMIES
  )
    return fail("军团数量已达上限");
  if (w.economy.accounts[faction].money < cost) return noFunds(cost);
  let serial = w.nextOrder,
    id: string,
    name: string;
  do {
    id = `levy-${++serial}`;
    name = `${banner(w.identity, faction)}·${units[type].name}${serial}营`;
  } while (
    w.armies.some(
      (a) =>
        a.name === name ||
        a.id === id ||
        a.cohorts.some((c) => c.id === id + "-0"),
    )
  );
  const a: Army = {
    id,
    name,
    factionId: faction,
    position: { ...base.position },
    facing: faction === "sheng" ? 0 : Math.PI,
    cohorts: [newGroup(id + "-0", type, count)],
    recruitsTotal: count,
    initialStrength: count,
    formationStrength: count,
    morale: 75,
    organization: 75,
    stamina: 100,
    food: w.economy.rations.capacity,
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
  if (civilian && w.theater) {
    a.cohorts[0].cityLevy = true;
    w.theater.levied = (w.theater.levied ?? 0) + count;
  } else if (w.theater) {
    const profile = service(battlePool(w.theater, faction));
    const veterans = Math.round((count * profile.veteranPercent) / 100);
    a.cohorts = [veterans, count - veterans]
      .map((n, i) => ({
        ...newGroup(id + "-" + i, type, n),
        training: profile.training,
        experience: i ? 18 : 55,
        battleStartExperience: i ? 18 : 55,
      }))
      .filter((c) => c.count > 0);
  }
  pay(w, faction, cost);
  w.nextOrder = serial;
  w.armies.push(a);
  return {
    ...report(
      w,
      faction,
      `${base.name}新编${a.name}，${civilian ? "征入新兵" : "招募"}${count}人，支出${cost}钱。`,
      true,
    ),
    id,
  };
}

export function returningArmies(w: World, faction: Faction) {
  if (w.economy?.recruitment !== "routed") return [];
  return w.armies.filter(
    (a) => a.factionId === faction && !strength(a) && returneeCount(a) > 0,
  );
}

function regroupPosition(w: World, a: Army) {
  const base = headquarters(w, a.factionId);
  if (!base) return;
  const p = findFreePosition(w, a, base.position);
  if (p && withinReach(w.map, base.position, p, RECRUIT_RADIUS)) return p;
}

// An empty roster may still have enough survivors and income to take the field.
// In escort chapters count just the cohorts that can satisfy the objective.
export function recoverableReturnees(
  w: World,
  faction: Faction,
  origins?: readonly string[],
) {
  const e = w.economy;
  if (e?.recruitment !== "routed" || !headquarters(w, faction)) return 0;
  const account = e.accounts[faction];
  let money = account.income ? Number.MAX_SAFE_INTEGER : account.money;
  let total = 0;
  for (const a of returningArmies(w, faction)) {
    const eligible = a.cohorts.reduce(
      (n, c) =>
        n +
        (!origins || origins.includes(c.origin ?? "") ? (c.returnees ?? 0) : 0),
      0,
    );
    if (!eligible) continue;
    const count = maxRecruitCount(money, eligible, "routed");
    if (!count || (!total && !regroupPosition(w, a))) continue;
    if (count < returneeCount(a) && w.armies.length >= 128) continue;
    money -= recruitCost(count, "routed");
    total += count;
  }
  return total;
}

export function regroup(
  w: World,
  faction: Faction,
  armyId: string,
  count: number,
): { ok: boolean; message: string; id?: string } {
  const e = w.economy;
  if (e?.recruitment !== "routed" || w.result || w.phase !== "battle")
    return fail("仅在招募溃兵模式的战斗中可以收拢");
  if (!headquarters(w, faction)) return noBase();
  const source = returningArmies(w, faction).find((a) => a.id === armyId);
  if (!source || !validCount(count) || count > returneeCount(source))
    return fail("归营溃兵不足，请选择原部队并填写可收拢人数");
  const cost = recruitCost(count, "routed");
  if (e.accounts[faction].money < cost) return noFunds(cost);
  const partial = count < returneeCount(source);
  if (
    (partial && w.armies.length >= 128) ||
    w.armies.filter((a) => a.factionId === faction && strength(a)).length >=
      MAX_PLAYER_ARMIES
  )
    return fail("军团数量已达上限");
  const position = regroupPosition(w, source);
  if (!position) return fail("大本营附近没有展开空间，请移开驻军");

  // A complete return restores the original unit. A partial return transfers
  // part of its recorded starting strength to the detachment, never a new levy.
  const army = partial ? structuredClone(source) : source;
  if (partial) {
    do {
      army.id = "regroup-" + ++w.nextOrder;
      army.name = source.name + "·归队" + w.nextOrder;
    } while (
      w.armies.some(
        (a) =>
          a.id === army.id ||
          a.name === army.name ||
          a.cohorts.some((c) => c.id.startsWith(army.id + "-")),
      )
    );
    army.initialStrength = count;
    source.initialStrength -= count;
    army.formationStrength = Math.min(count, source.formationStrength ?? count);
    if (source.formationStrength !== undefined)
      source.formationStrength -= army.formationStrength;
    army.lossCarry = 0;
    w.armies.push(army);
  }
  let rest = count;
  for (const [i, c] of army.cohorts.entries()) {
    const original = source.cohorts[i];
    c.count = Math.min(rest, original.returnees ?? 0);
    rest -= c.count;
    if (partial) {
      c.id = army.id + "-" + i;
      c.battleStartCount = c.count;
      original.battleStartCount! -= c.count;
      if (original.returnees) {
        original.returnees -= c.count;
        if (!original.returnees) delete original.returnees;
      }
    }
    delete c.returnees;
  }
  if (partial) army.cohorts = army.cohorts.filter((c) => c.count);
  else army.cohorts.sort((a, b) => Number(b.count > 0) - Number(a.count > 0));
  army.position = position;
  army.status = "idle";
  army.morale = 75;
  army.organization = balance.rally.organization;
  army.strengthRoutTriggered = strength(army) < routStrengthLine(army);
  if (army.ai) army.ai.decisionAt = 0;
  pay(w, faction, cost);
  return {
    ...report(
      w,
      faction,
      "大本营收拢" + army.name + "溃兵" + count + "人，支出" + cost + "钱。",
      true,
    ),
    id: army.id,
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
    const received = feed(
      raider,
      c.cargo / strength(raider),
      w.economy!.rations.capacity,
    );
    recordReview(
      w,
      raider.name + "截获运往" + target.name + "的押粮车",
      "event",
    );
    report(
      w,
      raider.factionId,
      `${raider.name}截获敌方押粮车，补充${received}，现有携粮${days(raider.food)}。`,
    );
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
  const received = feed(
    target,
    c.cargo / strength(target),
    w.economy!.rations.capacity,
  );
  report(
    w,
    c.factionId,
    `押粮车抵达${target.name}，补充${received}，现有携粮${days(target.food)}。`,
  );
  return false;
}

// All purchases, including those made by the AI, go through the same commands.
// Keep one dispatch in reserve for each living formation before optional spending.
function spendForAI(w: World) {
  const faction = "shuo",
    e = w.economy!;
  const own = w.armies.filter((a) => a.factionId === faction && strength(a));
  if (e.recruitment === "routed") {
    const reserve = e.regroupOnly
      ? 0
      : own.reduce(
          (total, a) => total + convoyQuote(strength(a), e.rations).cost,
          0,
        );
    for (const a of returningArmies(w, faction)) {
      const count = maxRecruitCount(
        e.accounts[faction].money - reserve,
        returneeCount(a),
        "routed",
      );
      if (count && regroup(w, faction, a.id, count).ok) break;
    }
    if (!allowsForts(w)) return;
  } else if (!w.longMarch && own.length < 20 && w.tick % 120 === 0) {
    // A damaged camp may send its own alarm even if the field army has no line of sight.
    const siege = recruitingBases(w, faction).find((site) => site.besieged);
    if (siege && e.accounts[faction].money >= COST.recruit) {
      const levy = raiseArmy(w, faction, "spearmen", RECRUIT_COUNT, siege.id);
      const guard = levy.ok && w.armies.find((a) => a.id === levy.id);
      if (guard)
        guard.ai = {
          role: "guard",
          splitUsed: true,
          decisionAt: 0,
          recovering: false,
          ambushUntil: 0,
        };
    }
  }
  if (!own.length) return;
  const reserve = own.reduce(
      (total, a) => total + convoyQuote(strength(a), e.rations).cost,
      0,
    ),
    account = e.accounts[faction];
  for (const a of own) {
    if (
      e.recruitment !== "routed" &&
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
    guards.some(
      (a) =>
        a.food > 0 &&
        a.status !== "routed" &&
        !isConcealed(a) &&
        buildFort(
          w,
          faction,
          a.position,
          Math.atan2(Math.cos(a.facing), -Math.sin(a.facing)),
        ).ok,
    );
  }
  if (
    e.recruitment !== "routed" &&
    w.tick % (CONVOY_INTERVAL * 2) === 0 &&
    account.money >=
      reserve + COST.recruit + convoyQuote(RECRUIT_COUNT, e.rations).cost
  ) {
    if (w.longMarch) own.some((a) => recruit(w, faction, a.id).ok);
    else if (own.length < 16)
      raiseArmy(w, faction, RECRUIT_TYPES[own.length % RECRUIT_TYPES.length]);
  }
}

export function updateEconomy(w: World) {
  const e = w.economy;
  if (!e || w.phase !== "battle" || w.result || !w.tick) return;
  updateForts(w);
  if (e.convoys.length) {
    const byId = new Map(w.armies.map((a) => [a.id, a]));
    e.convoys = e.convoys.filter((c) => {
      const target = byId.get(c.armyId);
      return (
        target &&
        target.factionId === c.factionId &&
        strength(target) &&
        advanceCart(w, c, target)
      );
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
  if (!e.regroupOnly && w.tick % deliveryInterval(e.rations) === 0) {
    for (const faction of factions) {
      if (!headquarters(w, faction)) continue;
      const recipients = w.armies
        .filter(
          (a) =>
            a.factionId === faction &&
            strength(a) &&
            !a.supplyPaused &&
            (a.food <= e.rations.capacity - e.rations.load + 1e-9 ||
              a.food <= e.rations.capacity * 0.3),
        )
        .sort((a, b) => a.food - b.food || a.id.localeCompare(b.id));
      for (const a of recipients) {
        if (
          e.accounts[faction].money < convoyQuote(strength(a), e.rations).cost
        )
          continue;
        dispatchConvoy(w, faction, a.id, true);
      }
    }
  }
  if (!w.duel && w.tick % INCOME_INTERVAL === 0) spendForAI(w);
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
  // Each paid shipment continues to the combined unit. Preserve physical
  // cargo even when two long supply lines are consolidated at capacity.
  const own = e.convoys.filter((c) => c.armyId === merged.id);
  e.convoys = e.convoys.filter((c) => {
    if (c.armyId !== removedId) return true;
    if (own.length >= MAX_IN_TRANSIT) {
      own.at(-1)!.cargo += c.cargo;
      return false;
    }
    c.armyId = merged.id;
    own.push(c);
    return true;
  });
  updateFoodStatus(w, merged);
}

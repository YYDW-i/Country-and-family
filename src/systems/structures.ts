import type { Army, Faction, Point, World, Facility } from "../core/types";
import { clamp, strength } from "../core/world";
import { distance } from "./map";
import { withinReach } from "./supplyRoutes";
import { isConcealed } from "./ambush";

export const FORT_HALF_LENGTH = 6;
export const FORT_COVER = 1.8;
export const FORT_DEFENSE = 1.3;
export const FORT_BUILD_TICKS = 120;
export const FORT_HP = 360;
export const HQ_HP = 1200;
export interface Fort {
  factionId: Faction;
  position: Point;
  angle: number;
  progress: number;
  hp: number;
}
export const newBases = () => ({
  sheng: { hp: HQ_HP, capturedIncome: 0 },
  shuo: { hp: HQ_HP, capturedIncome: 0 },
});
export function baseSite(w: World, faction: Faction) {
  const id =
    faction === "sheng" ? "west" : w.scenarioId === "lm-wuqi" ? "pass" : "city";
  return w.map.facilities.find((f) => f.id === id);
}
export function validCenter(w: World, p: Point) {
  return (
    !!p &&
    Number.isFinite(p.x) &&
    Number.isFinite(p.y) &&
    p.x >= 0 &&
    p.y >= 0 &&
    p.x < w.map.size &&
    p.y < w.map.size
  );
}
export function distanceToFort(f: Pick<Fort, "angle" | "position">, p: Point) {
  const dx = p.x - f.position.x,
    dy = p.y - f.position.y;
  const x = Math.cos(f.angle),
    y = Math.sin(f.angle);
  const along = clamp(dx * x + dy * y, -FORT_HALF_LENGTH, FORT_HALF_LENGTH);
  return Math.hypot(dx - x * along, dy - y * along);
}
export function fortDefense(w: World, a: Army) {
  return w.economy?.forts.some(
    (f) =>
      f.factionId === a.factionId &&
      f.progress === FORT_BUILD_TICKS &&
      distanceToFort(f, a.position) <= FORT_COVER,
  )
    ? FORT_DEFENSE
    : 1;
}
function damage(a: Army) {
  return Math.min(5, Math.ceil(strength(a) / 1000));
}
export function updateForts(w: World) {
  const e = w.economy;
  if (!e?.forts.length) return;
  e.forts = e.forts.filter((f) => {
    let hits = 0;
    for (const a of w.armies) {
      if (
        a.factionId === f.factionId ||
        a.status === "routed" ||
        (a.marchUntil ?? -1) >= w.tick ||
        !a.food ||
        isConcealed(a) ||
        Math.abs(f.position.x - a.position.x) > FORT_HALF_LENGTH + 2.5 ||
        Math.abs(f.position.y - a.position.y) > FORT_HALF_LENGTH + 2.5
      )
        continue;
      if (distanceToFort(f, a.position) <= 2.5) hits += damage(a);
    }
    f.hp -= hits;
    const site =
      "（" + Math.floor(f.position.x) + "，" + Math.floor(f.position.y) + "）";
    if (f.hp <= 0) {
      w.events.push({ tick: w.tick, text: "工事" + site + "已被摧毁。" });
      return false;
    }
    if (f.progress < FORT_BUILD_TICKS && ++f.progress === FORT_BUILD_TICKS)
      w.events.push({
        tick: w.tick,
        factionId: f.factionId,
        text: "工事" + site + "完工，沿线友军防御提高30%。",
      });
    return true;
  });
}

export const PASS_HP = 900;
export const SIEGE_RADIUS = 5;
export const occupies = (a: Army, f: Facility) =>
  Math.floor(a.position.x) === Math.floor(f.position.x) &&
  Math.floor(a.position.y) === Math.floor(f.position.y);
export function baseFaction(w: World, f: Facility) {
  if (f.id === "west") return "sheng";
  if (f.id === (w.scenarioId === "lm-wuqi" ? "pass" : "city")) return "shuo";
}
export function isCamp(w: World, f: Facility) {
  return !!baseFaction(w, f) || (!!w.map.customName && f.type === "camp");
}
export function fortified(w: World, f: Facility) {
  return !!w.economy && (isCamp(w, f) || f.type === "pass");
}
export function ownedBases(w: World, side: Faction) {
  return w.map.facilities.filter((f) => f.owner === side && isCamp(w, f));
}
export function siteLimit(w: World, f: Facility) {
  return isCamp(w, f) ? HQ_HP : PASS_HP;
}
export function siteState(w: World, f: Facility) {
  const home = baseFaction(w, f);
  if (home && w.economy) return w.economy.bases[home];
  f.hp ??= siteLimit(w, f);
  return f as Facility & { hp: number };
}
export function initSites(w: World) {
  for (const f of w.map.facilities) {
    if (!fortified(w, f)) continue;
    if (!baseFaction(w, f)) f.hp = siteLimit(w, f);
    if (!isCamp(w, f)) f.food = 0;
  }
  for (const side of ["sheng", "shuo"] as const) {
    const sites = ownedBases(w, side);
    if (sites.length <= 1) continue;
    const income = w.economy!.accounts[side].income;
    sites.forEach((f, i) => {
      f.incomeShare =
        Math.floor(income / sites.length) + (i < income % sites.length ? 1 : 0);
    });
  }
}
export function siteDefense(w: World, a: Army) {
  if (!w.economy) return 1;
  let factor = 1;
  for (const f of w.map.facilities) {
    if (
      f.owner !== a.factionId ||
      distance(a.position, f.position) > 3 ||
      !fortified(w, f) ||
      siteState(w, f).hp <= 0
    )
      continue;
    if (!withinReach(w.map, f.position, a.position, 3)) continue;
    factor = Math.max(factor, isCamp(w, f) ? 1.35 : 1.65);
  }
  return factor;
}
function transfer(w: World, f: Facility, side: Faction) {
  const former = f.owner;
  if (!former || !isCamp(w, f)) return;
  const e = w.economy!,
    from = e.accounts[former],
    to = e.accounts[side];
  const home = baseFaction(w, f);
  const restore = (home ?? f.origin) === side;
  const count = ownedBases(w, former).length;
  // With one camp the previous treasury rule applies. Additional camps each
  // carry a fixed share of the initial hourly income across changes of owner.
  const capturedElsewhere = ownedBases(w, former).reduce((sum, site) => {
    if (site === f) return sum;
    const primary = baseFaction(w, site);
    return (
      sum +
      (site.incomeShare ?? (primary ? e.bases[primary].capturedIncome : 0))
    );
  }, 0);
  const income = Math.min(
    from.income,
    f.incomeShare ??
      (restore && home
        ? e.bases[home].capturedIncome
        : Math.max(0, from.income - capturedElsewhere)),
  );
  const money = restore ? 0 : Math.floor(from.money / Math.max(1, count));
  if (home) e.bases[home].capturedIncome = restore ? 0 : income;
  to.money = Math.min(Number.MAX_SAFE_INTEGER, to.money + money);
  from.money -= money;
  from.income -= income;
  to.income += income;
  w.events.push({
    tick: w.tick,
    factionId: side,
    text:
      f.name +
      (restore ? "收复" : "陷落") +
      "，接收军费 " +
      money +
      " 钱，每时收入 +" +
      income +
      "。原守方停止从此营发车与招募。",
  });
}

// A breach opens the gate. Only a unit standing on its actual tile takes it.
export function besiege(w: World, f: Facility, nearby: Army[]): Faction | null {
  const state = siteState(w, f),
    cap = siteLimit(w, f);
  f.besieged = false;
  const eligible = nearby.filter(
    (a) =>
      a.food > 0 &&
      (!a.orders[0]?.targetSiteId || a.orders[0].targetSiteId === f.id) &&
      (a.marchUntil ?? -1) < w.tick &&
      withinReach(w.map, a.position, f.position, SIEGE_RADIUS),
  );
  const attackers = eligible.filter((a) => a.factionId !== f.owner);
  const locked = attackers.filter((a) => a.orders[0]?.targetSiteId === f.id);
  const units = locked.length ? locked : attackers;
  const side = units[0]?.factionId;
  if (!side || (!locked.length && nearby.some((a) => a.factionId !== side))) {
    if (f.owner && w.tick > 0 && state.hp < cap)
      state.hp = Math.min(cap, state.hp + 1);
    return null;
  }
  if (units.some((a) => a.factionId !== side)) return null;

  f.besieged = true;
  if (state.hp === cap)
    w.events.push({ tick: w.tick, text: f.name + "正遭进攻！" });
  const before = state.hp;
  state.hp = Math.max(
    0,
    state.hp -
      Math.min(
        10,
        units.reduce((sum, a) => sum + damage(a), 0),
      ),
  );
  if (state.hp) return null;
  if (!eligible.some((a) => a.factionId === side && occupies(a, f))) {
    if (before)
      w.events.push({
        tick: w.tick,
        text: f.name + "已攻破，须进驻据点所在格才能占领。",
        factionId: side,
      });
    return null;
  }
  f.besieged = false;
  transfer(w, f, side);
  state.hp = Math.ceil(cap * 0.25);
  return side;
}

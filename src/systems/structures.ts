import type { Army, Faction, Point, World, Facility } from "../core/types";
import { clamp, strength } from "../core/world";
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

// A site's original faction is stable even after its flag changes.
export function breachBase(
  w: World,
  site: Facility,
  home: Faction,
  captor: Faction,
  nearby: Army[],
) {
  const e = w.economy!,
    base = e.bases[home];
  const hits = nearby.reduce((sum, a) => sum + (a.food > 0 ? damage(a) : 0), 0);
  if (!hits) return false;
  if (base.hp === HQ_HP)
    w.events.push({ tick: w.tick, text: site.name + "大本营正遭进攻！" });
  base.hp -= Math.min(10, hits);
  if (base.hp > 0) return false;
  base.hp = HQ_HP;
  const from = e.accounts[captor === "sheng" ? "shuo" : "sheng"],
    to = e.accounts[captor];
  if (captor !== home) {
    const { money, income } = from;
    to.money = Math.min(Number.MAX_SAFE_INTEGER, to.money + money);
    to.income += income;
    base.capturedIncome = income;
    from.money = from.income = 0;
    w.events.push({
      tick: w.tick,
      text:
        site.name +
        "陷落，接收军费 " +
        money +
        " 钱、每时收入 +" +
        income +
        "，原守方停止发车。",
      factionId: captor,
    });
  } else {
    const income = Math.min(from.income, base.capturedIncome);
    from.income -= income;
    to.income += income;
    base.capturedIncome = 0;
    w.events.push({
      tick: w.tick,
      text: site.name + "收复，恢复发车，每时收入 +" + income + "。",
      factionId: captor,
    });
  }
  return true;
}

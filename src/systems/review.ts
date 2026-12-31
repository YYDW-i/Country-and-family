import type { World, Faction, OrderKind } from "../core/types";
import { strength, clamp } from "../core/world";
import { allScenarios } from "../history/catalog";
import { HQ_HP, baseSite } from "./structures";
import { distance } from "./map";
import { armyLosses, returneeCount } from "./rally";
import {
  captureFrame,
  validFootage,
  type BattleFootage,
} from "./battleHighlights";
import units from "../../data/units.json";

export function lossRatio(own: number, enemy: number) {
  if (!own && !enemy) return "双方无损";
  if (!own) return "0 ∶ 1";
  if (!enemy) return "1 ∶ 0";
  // Normalize against the smaller loss so rounding never turns a loss into zero.
  const small = Math.min(own, enemy);
  const big = Math.max(own, enemy);
  const ratio = Math.round((100 * big) / small) / 100;
  const prefix = (big * 100) % small ? "≈" : "";
  return prefix + (own <= enemy ? "1 ∶ " + ratio : ratio + " ∶ 1");
}

export function finalReview(w: World) {
  // Reinforcing or splitting in camp must not rewrite a completed battle.
  const last = w.review?.at(-1);
  return last?.kind === "end" ? last : snapshot(w, "终局", "end");
}

export const orderLabels: Record<OrderKind, string> = {
  move: "行军",
  forcedMarch: "急行军",
  attack: "进攻",
  defend: "防御",
  retreat: "撤退",
  rest: "休整",
  charge: "冲锋",
  ambush: "埋伏",
};
function measure(w: World, side: Faction) {
  let men = 0,
    losses = 0,
    reserve = 0,
    org = 0,
    morale = 0,
    food = 0,
    routed = 0,
    power = 0,
    starving = 0;
  for (const a of w.armies) {
    if (a.factionId !== side) continue;
    const n = strength(a);
    men += n;
    const waiting = returneeCount(a);
    reserve += waiting;
    losses += armyLosses(a, n, waiting);
    org += a.organization * n;
    morale += a.morale * n;
    food += a.food * n;
    if (!a.food) starving += n;
    if (a.status === "routed") routed += n;
    else
      power +=
        Math.min(n, 1400) *
        units[a.cohorts[0].troopType].attack *
        (0.3 + a.organization * 0.007) *
        (0.5 + a.stamina * 0.005) *
        (0.15 + a.morale * 0.0085) *
        (0.5 + (0.5 * a.food) / (w.economy?.rations.capacity ?? 100));
  }
  const avg = (total: number) =>
    Math.round((total / Math.max(1, men)) * 10) / 10;
  const base = baseSite(w, side);
  return {
    men,
    losses,
    reserve,
    org: avg(org),
    morale: avg(morale),
    food: avg(food),
    routed,
    starving,
    sites: w.map.facilities.filter((f) => f.owner === side).length,
    hq: base?.owner === side ? (w.economy?.bases[side].hp ?? HQ_HP) : 0,
    money: w.economy?.accounts[side].money ?? 0,
    power: Math.round(power),
  };
}
export type ReviewPoint = {
  /** First point only. Unlike periodic samples it survives review compression. */
  footage?: BattleFootage;
  tick: number;
  label: string;
  kind: "order" | "event" | "sample" | "end";
  chance: number;
  own: ReturnType<typeof measure>;
  enemy: ReturnType<typeof measure>;
};
const difference = (x: number, y: number) => (x - y) / Math.max(1, x + y);
export function snapshot(
  w: World,
  label: string,
  kind: ReviewPoint["kind"],
): ReviewPoint {
  const own = measure(w, "sheng"),
    enemy = measure(w, "shuo");
  const scenario = allScenarios.find((s) => s.id === w.scenarioId)!;
  const rule = w.training?.victory ?? scenario.kind;
  const target = w.map.facilities.find(
    (f) => f.id === (w.training?.target ?? scenario.target),
  );
  const time = clamp(w.tick / (w.training?.limit ?? scenario.limit), 0, 1);
  let goal = 0;
  if (w.longMarch) {
    const count = w.map.battlefield?.checkpoints.length ?? 0;
    goal = count
      ? (16 * (w.longMarch.reachedObjectives?.length ?? 0)) / count
      : 0;
  } else if (rule === "defend") {
    goal =
      22 * time +
      (target?.owner === "shuo"
        ? -25
        : Math.min(0, (target?.capture ?? 0) / 12));
  } else if (w.duel) {
    // In a symmetric duel the clock runs down for both sides equally.
    if (rule === "capture") goal = (12 * (own.hq - enemy.hq)) / HQ_HP;
  } else if (rule === "capture" && target) {
    const nearest = Math.min(
      w.map.size,
      ...w.armies
        .filter(
          (a) =>
            a.factionId === "sheng" && strength(a) && a.status !== "routed",
        )
        .map((a) => distance(a.position, target.position)),
    );
    goal =
      12 * clamp(1 - nearest / (w.map.size * 0.5), 0, 1) +
      12 * (1 - enemy.hq / HQ_HP) -
      32 * time * time;
  } else if (rule === "annihilate") goal = enemy.men ? -30 * time * time : 25;
  const chance = Math.round(
    clamp(
      50 +
        30 * difference(own.power, enemy.power) +
        15 * difference(own.men, enemy.men) +
        2 * (own.sites - enemy.sites) +
        (8 * (own.hq - enemy.hq)) / HQ_HP +
        goal,
      1,
      99,
    ),
  );
  return { tick: w.tick, label: label.slice(0, 180), kind, chance, own, enemy };
}
export const REVIEW_LIMIT = 1600;
export function recordReview(
  w: World,
  label: string,
  kind: ReviewPoint["kind"] = "order",
  side?: Faction,
) {
  if (w.phase !== "battle" || w.result) return;
  if (w.duel) {
    // Ordinary single-player logs can contain private names and locations.
    // Only the authoritative duel may record per-seat orders and visible events.
    if (!w.duelReviews || (!side && kind !== "sample" && kind !== "end"))
      return;
    const point = snapshot(w, label, kind);
    for (const seat of ["sheng", "shuo"] as const) {
      if (side && side !== seat) continue;
      const points = w.duelReviews[seat];
      if (kind === "sample" && points.at(-1)?.tick === w.tick) continue;
      appendPoint(
        points,
        seat === "sheng"
          ? { ...point }
          : {
              ...point,
              own: point.enemy,
              enemy: point.own,
              chance: 100 - point.chance,
            },
      );
      if (points.length === 1 || kind === "end")
        captureFrame(w, kind === "end" ? label : undefined, seat);
    }
    return;
  }
  const points = (w.review ??= []);
  if (!points.length)
    points.push(snapshot(w, w.tick ? "从此刻开始记录" : "开战部署", "sample"));
  if (kind === "sample" && points.at(-1)?.tick === w.tick) return;
  appendPoint(points, snapshot(w, label, kind));
  if (kind === "end") captureFrame(w, label);
}
function appendPoint(points: ReviewPoint[], point: ReviewPoint) {
  if (points.length >= REVIEW_LIMIT) {
    // 优先压缩定时采样，始终留下首帧和近期决策。
    const i = points.findIndex((p, i) => i > 0 && p.kind === "sample");
    points.splice(i > 0 ? i : 1, 1);
  }
  points.push(point);
}
export function validateReview(w: World) {
  if (w.review === undefined) return;
  const valid = (n: number) =>
    Number.isFinite(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER;
  if (
    !Array.isArray(w.review) ||
    w.review.length > REVIEW_LIMIT ||
    !w.review.every(
      (p, i) =>
        p &&
        (p.footage === undefined || (i === 0 && validFootage(p.footage, w))) &&
        typeof p.label === "string" &&
        p.label.length <= 180 &&
        ["order", "event", "sample", "end"].includes(p.kind) &&
        Number.isInteger(p.tick) &&
        p.tick >= (w.review![i - 1]?.tick ?? 0) &&
        p.tick <= w.tick &&
        Number.isInteger(p.chance) &&
        p.chance >= 1 &&
        p.chance <= 99 &&
        [p.own, p.enemy].every(
          (s) =>
            s &&
            (s.reserve === undefined || valid(s.reserve)) &&
            [
              s.men,
              s.losses,
              s.org,
              s.morale,
              s.food,
              s.routed,
              s.starving,
              s.sites,
              s.hq,
              s.money,
              s.power,
            ].every(valid),
        ),
    )
  )
    throw Error("复盘记录无效");
}

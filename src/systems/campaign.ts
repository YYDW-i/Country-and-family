import { defaultIdentity } from "../core/identity";
import { recordReview } from "./review";
import type { Faction, World } from "../core/types";
import { strength } from "../core/world";
import { distance } from "./map";
import { allScenarios as scenarios } from "../history/catalog";
import { updateHistoricalObjectives } from "../history/cartography";
import { marchOutcome } from "../history/campaign";
import balance from "../../data/balance.json";
import { isConcealed } from "./ambush";
import {
  fortified,
  besiege,
  occupies,
  postGuard,
  SIEGE_RADIUS,
} from "./structures";
import { canAwaitFood, recoverableReturnees } from "./economy";
export function finishBattle(w: World, winner: Faction, reason: string) {
  if (w.result) return;
  recordReview(w, reason, "end");
  w.result = { winner, reason, tick: w.tick };
  w.phase = "report";
  w.events.push({ tick: w.tick, text: reason });
}
// Capture precedes the economic tick so a breached base cannot dispatch
// a final automatic convoy or spend the balance being transferred.
export function updateControl(w: World, protectedSites?: ReadonlySet<string>) {
  if (w.result) return;
  for (const f of w.map.facilities) {
    const nearby = w.armies.filter(
        (a) =>
          strength(a) > 0 &&
          a.status !== "routed" &&
          !isConcealed(a) &&
          distance(a.position, f.position) < SIEGE_RADIUS,
      ),
      sheng = nearby.some((a) => a.factionId === "sheng"),
      shuo = nearby.some((a) => a.factionId === "shuo");
    let captor: Faction | null = null;
    if (fortified(w, f)) {
      f.capture = 0;
      captor = besiege(w, f, nearby, protectedSites?.has(f.id));
    } else if (sheng !== shuo) {
      const side = sheng ? "sheng" : "shuo";
      if (f.owner !== side) {
        const sign = sheng ? 1 : -1;
        f.capture = sign * (Math.max(0, sign * f.capture) + 1);
        if (Math.abs(f.capture) >= balance.campaign.captureMinutes)
          captor = side;
      } else f.capture = 0;
    } else f.capture = 0;
    if (captor) {
      const former = f.owner;
      f.owner = captor;
      f.capture = 0;
      if (fortified(w, f)) {
        const guard = nearby.find(
          (a) => a.factionId === captor && a.food > 0 && occupies(a, f),
        );
        const intent = guard?.orders[0];
        if (
          guard &&
          guard.orders.length <= 1 &&
          (!intent ||
            intent.targetSiteId === f.id ||
            (!intent.path.length && !intent.targetArmyId))
        )
          postGuard(w, guard, f);
      }
      recordReview(
        w,
        (captor === "sheng" ? "我军占领" : "敌军占领") + f.name,
        "event",
      );
      w.events.push({
        tick: w.tick,
        text: `${f.name}已由${(w.identity ?? defaultIdentity)[captor]}控制。`,
        factionId: captor,
      });
      if (former)
        w.events.push({
          tick: w.tick,
          text: `${f.name}已失守。`,
          factionId: former,
        });
    }
  }
}

export function checkVictory(w: World) {
  updateControl(w);
  checkOutcome(w);
}
export function checkOutcome(w: World) {
  if (w.result) return;
  if (w.longMarch) {
    updateHistoricalObjectives(w);
    const result = marchOutcome(w);
    if (result) finishBattle(w, result.winner, result.reason);
    return;
  }
  const scenario = scenarios.find((s) => s.id === w.scenarioId)!;
  const kind = w.training?.victory ?? scenario.kind;
  const target = w.map.facilities.find(
    (f) => f.id === (w.training?.target ?? scenario.target),
  );
  if (w.duel && w.training) {
    const { victory, limit } = w.training;
    const remaining = (side: Faction) =>
      w.armies.reduce(
        (n, a) => n + (a.factionId === side ? strength(a) : 0),
        0,
      ) || recoverableReturnees(w, side);
    const west = remaining("sheng"),
      east = remaining("shuo");
    const decide = (winner: Faction | null, reason: string) => {
      finishBattle(w, winner ?? "sheng", reason);
      if (!winner) w.result!.draw = true;
    };
    if (!west || !east)
      return decide(west ? "sheng" : east ? "shuo" : null, "战场兵力耗尽");
    if (victory === "capture") {
      const a = target?.owner === "sheng",
        b = w.map.facilities.find((f) => f.id === "west")?.owner === "shuo";
      if (a || b)
        return decide(
          a && b ? null : a ? "sheng" : "shuo",
          a && b ? "双方同时攻下主营" : "主营被攻占",
        );
    }
    if (victory === "defend") {
      if (target?.owner === "shuo")
        return decide("shuo", target.name + "被攻克");
      if (w.tick >= limit) return decide("sheng", "守方坚持至时限");
    } else if (w.tick >= limit)
      return decide(null, "时限已到，双方均未达成目标");
    return;
  }
  if (kind === "capture" && target?.owner === "sheng")
    finishBattle(w, "sheng", `已攻克${target.name}，诸军告捷！`);
  else if (kind === "defend" && target?.owner === "shuo")
    finishBattle(w, "shuo", `${target.name}失守，防线崩溃。`);
  else if (
    !w.armies.some(
      (a) =>
        a.factionId === "sheng" && strength(a) > 0 && a.status !== "routed",
    ) &&
    !canAwaitFood(w, "sheng") &&
    !recoverableReturnees(w, "sheng")
  )
    finishBattle(w, "shuo", "主力军团失去战斗能力。");
  else if (
    kind === "annihilate" &&
    !w.armies.some((a) => a.factionId === "shuo" && strength(a) > 0) &&
    !recoverableReturnees(w, "shuo")
  )
    finishBattle(w, "sheng", "敌军已被全歼，诸军告捷！");
  else if (w.tick >= (w.training?.limit ?? scenario.limit))
    finishBattle(
      w,
      kind === "defend" ? "sheng" : "shuo",
      kind === "defend"
        ? w.training
          ? `${target!.name}仍在我军手中，死守成功！`
          : "援军已至，守关任务完成。"
        : "未能于时限内达成战役目标。",
    );
}

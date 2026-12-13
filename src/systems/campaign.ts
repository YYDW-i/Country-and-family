import type { Faction, World } from "../core/types";
import { strength } from "../core/world";
import { distance } from "./map";
import { allScenarios as scenarios } from "../history/catalog";
import { updateHistoricalObjectives } from "../history/cartography";
import { marchOutcome } from "../history/campaign";
import balance from "../../data/balance.json";
import { isConcealed } from "./ambush";
export function finishBattle(w: World, winner: Faction, reason: string) {
  if (w.result) return;
  w.result = { winner, reason, tick: w.tick };
  w.phase = "report";
  w.events.push({ tick: w.tick, text: reason });
}
export function checkVictory(w: World) {
  if (w.result) return;
  const scenario = scenarios.find((s) => s.id === w.scenarioId)!,
    target = w.map.facilities.find((f) => f.id === scenario.target)!;
  for (const f of w.map.facilities) {
    const nearby = w.armies.filter(
        (a) =>
          strength(a) > 0 &&
          a.status !== "routed" &&
          !isConcealed(a) &&
          distance(a.position, f.position) < 5,
      ),
      sheng = nearby.some((a) => a.factionId === "sheng"),
      shuo = nearby.some((a) => a.factionId === "shuo");
    if (sheng !== shuo) {
      const captor: Faction = sheng ? "sheng" : "shuo";
      if (f.owner !== captor) {
        if (
          (captor === "sheng" && f.capture < 0) ||
          (captor === "shuo" && f.capture > 0)
        )
          f.capture = 0;
        f.capture += captor === "sheng" ? 1 : -1;
        if (Math.abs(f.capture) >= balance.campaign.captureMinutes) {
          const former = f.owner;
          f.owner = captor;
          f.capture = 0;
          w.events.push({
            tick: w.tick,
            text: `${f.name}已由${captor === "sheng" ? "大晟" : "北朔"}控制。`,
            factionId: captor,
          });
          if (former)
            w.events.push({
              tick: w.tick,
              text: `${f.name}已失守。`,
              factionId: former,
            });
        }
      } else f.capture = 0;
    } else f.capture = 0;
  }
  if (w.longMarch) {
    updateHistoricalObjectives(w);
    const result = marchOutcome(w);
    if (result) finishBattle(w, result.winner, result.reason);
    return;
  }
  if (scenario.kind === "capture" && target.owner === "sheng")
    finishBattle(w, "sheng", `已攻克${target.name}，诸军告捷！`);
  else if (scenario.kind === "defend" && target.owner === "shuo")
    finishBattle(w, "shuo", `${target.name}失守，防线崩溃。`);
  else if (
    !w.armies.some(
      (a) =>
        a.factionId === "sheng" && strength(a) > 0 && a.status !== "routed",
    )
  )
    finishBattle(w, "shuo", "主力军团失去战斗能力。");
  else if (w.tick >= scenario.limit)
    finishBattle(
      w,
      scenario.kind === "defend" ? "sheng" : "shuo",
      scenario.kind === "defend"
        ? "援军已至，守关任务完成。"
        : "未能于时限内达成战役目标。",
    );
}

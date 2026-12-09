import type { Faction, OrderKind, World } from "../core/types";
import { strength } from "../core/world";
import { issueOrder, issueAttack } from "../core/commands";
import { distance } from "./map";
import { observe } from "./intelligence";
import scenarios from "../../data/scenarios.json";
export function random(w: World) {
  w.rng = (Math.imul(w.rng, 1664525) + 1013904223) >>> 0;
  return w.rng / 4294967296;
}
export function updateAI(w: World, faction: Faction = "shuo") {
  const view = observe(w, faction),
    scenario = scenarios.find((s) => s.id === w.scenarioId)!;
  for (const a of view.armies) {
    if (!strength(a) || a.status === "routed") continue;
    const enemy = view.contacts
      .filter((c) => c.current)
      .sort(
        (x, y) =>
          distance(x.position, a.position) - distance(y.position, a.position),
      )[0];
    const objective = view.map.facilities.find(
      (f) =>
        f.id ===
        (faction === "shuo"
          ? scenario.kind === "defend"
            ? scenario.target
            : "west"
          : scenario.target),
    )!.position;
    const candidates = [
      {
        score: 20 + random(w) * 5,
        targetArmyId: undefined as string | undefined,
        task: "夺取目标",
        kind: "attack" as OrderKind,
        target: objective,
      },
      {
        score: enemy ? 70 - distance(enemy.position, a.position) : -1,
        targetArmyId: enemy?.id,
        task: "拦截可见敌军",
        kind: "attack" as OrderKind,
        target: enemy?.position ?? objective,
      },
      {
        score: a.organization < 35 || a.morale < 30 || a.food < 20 ? 100 : -1,
        targetArmyId: undefined as string | undefined,
        task: "撤退补给",
        kind: "retreat" as OrderKind,
        target:
          view.map.facilities.find(
            (f) => f.owner === faction && f.type !== "bridge",
          )?.position ?? a.position,
      },
      {
        score: a.stamina < 35 ? 95 : -1,
        targetArmyId: undefined as string | undefined,
        task: "就地休整",
        kind: "rest" as OrderKind,
        target: a.position,
      },
    ].sort((a, b) => b.score - a.score);
    const { kind, target, task, targetArmyId } = candidates[0];
    if (a.status === "fighting" && kind === "attack") continue;
    if (a.orders[0]?.kind === kind && distance(a.orders[0].target, target) < 3)
      continue;
    if (
      (targetArmyId
        ? issueAttack(w, faction, [a.id], targetArmyId)
        : issueOrder(w, faction, [a.id], kind, target)
      ).ok
    )
      w.aiLog.push({ tick: w.tick, armyId: a.id, task });
  }
  w.aiLog = w.aiLog.slice(-200);
}

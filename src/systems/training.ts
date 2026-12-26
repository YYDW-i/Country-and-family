import { scaleMap } from "./map";
import { startingPositions } from "./customMaps";
import type { GameMap, World } from "../core/types";
import { createWorld } from "../core/world";
import {
  configureOpening,
  initEconomy,
  openingAccounts,
  type Recruitment,
} from "./economy";
import { allScenarios } from "../history/catalog";
import scenarios from "../../data/scenarios.json";

type Rules = NonNullable<World["training"]>;
export type Victory = Rules["victory"];

export const defaultDays = { capture: 14, defend: 10, annihilate: 30 };
export function trainingRules(
  scenarioId: string,
  victory: Victory,
  days = defaultDays[victory],
): Rules {
  if (!Number.isInteger(days) || days < 1 || days > 365)
    throw Error("战役时限须为 1 至 365 整日");
  const limit = days * 1440;
  if (!scenarios.some((s) => s.id === scenarioId))
    throw new Error("仅普通地图可自定胜利方式");
  switch (victory) {
    case "capture":
      return { victory, target: "city", limit };
    case "defend":
      return {
        victory,
        target: scenarioId === "cangling" ? "pass" : "west",
        limit,
      };
    case "annihilate":
      return { victory, target: "", limit };
    default:
      throw new Error("未知胜利方式");
  }
}

export function createTraining(
  scenarioId: string,
  victory: Victory,
  mapSize = 256,
  difficulty: World["difficulty"] = "normal",
  custom?: GameMap,
  days?: number,
  recruitment: Recruitment = "standard",
) {
  const rules = trainingRules(scenarioId, victory, days);
  const w = createWorld(scenarioId, 1948, mapSize);
  if (custom) {
    const map = scaleMap(structuredClone(custom), mapSize);
    for (const f of map.facilities) {
      const base = w.map.facilities.find((b) => b.id === f.id);
      f.owner =
        f.id === "west"
          ? "sheng"
          : f.id === "city"
            ? "shuo"
            : (f.origin ?? null);
      f.food = f.type === "pass" ? 0 : (base?.food ?? 60000);
      delete f.besieged;
      delete f.hp;
      delete f.incomeShare;
      f.capture = 0;
    }
    const slots = startingPositions(map);
    w.map = map;
    for (const a of w.armies) a.position = slots[a.factionId].shift()!;
  }
  w.training = rules;
  w.phase = "camp";
  w.difficulty = difficulty;
  initEconomy(w, undefined, undefined, recruitment);
  return w;
}

export function inheritTrainingOpening(previous: World, next: World) {
  if (!previous.training || !next.training || !previous.economy) return;
  next.identity = previous.identity;
  configureOpening(
    next,
    openingAccounts(previous),
    previous.economy.rations,
    previous.economy.recruitment ?? "standard",
  );
}

export function trainingMission(w: World) {
  if (!w.training) {
    const scenario = allScenarios.find((s) => s.id === w.scenarioId)!;
    return {
      name: scenario.name,
      description: scenario.objective,
      target: scenario.target,
      limit: w.longMarch?.limit ?? scenario.limit,
    };
  }
  const { victory, target, limit } = w.training;
  const place = w.map.facilities.find((f) => f.id === target)?.name;
  const days = limit / 1440;
  const [name, description] =
    victory === "capture"
      ? ["攻占", `${days}日内攻占${place}，击破城防后进驻城格。`]
      : victory === "defend"
        ? ["死守", `死守${place}${days}日。若据点失守，立即战败。`]
        : ["全歼", `${days}日内全歼敌军。溃军仍算兵力，占城不计胜。`];
  return { name, description, target, limit };
}

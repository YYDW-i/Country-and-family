import type { Army, World, TroopType } from "./types";
import { makeMap } from "../systems/map";
import scenarios from "../../data/scenarios.json";
import { marchStage } from "../history/catalog";
import { configureLongMarch } from "../history/campaign";
export const strength = (a: Army) => a.cohorts.reduce((s, c) => s + c.count, 0);
export function average(a: Army, key: "training" | "experience" | "equipment") {
  const n = strength(a);
  return n ? a.cohorts.reduce((s, c) => s + c.count * c[key], 0) / n : 0;
}
export const veterans = (a: Army) =>
  a.cohorts.filter((c) => c.experience >= 40).reduce((s, c) => s + c.count, 0);
export const clamp = (v: number, min = 0, max = 100) =>
  Math.max(min, Math.min(max, v));
export function createWorld(
  scenarioId = "linchuan",
  seed = 1948,
  mapSize = 128,
): World {
  const history = marchStage(scenarioId);
  if (history)
    return configureLongMarch(createWorld("linchuan", seed, 384), history);
  const types: TroopType[] = [
    "heavyInfantry",
    "spearmen",
    "archers",
    "lightCavalry",
    "lightInfantry",
    "heavyCavalry",
  ];
  const armies: Army[] = [];
  const scenario = scenarios.find((s) => s.id === scenarioId);
  if (!scenario) throw new Error("未知战役");
  for (const faction of ["sheng", "shuo"] as const)
    for (let i = 0; i < scenario.armyCount; i++) {
      const count = [4200, 3600, 2800, 2400, 3200, 1800][i % 6];
      armies.push({
        id: (faction === "sheng" ? "s" : "n") + i,
        name: (faction === "sheng"
          ? ["玄甲军", "长风营", "穿云营", "骁骑营", "武卫军", "虎贲骑"]
          : ["铁浮屠", "北府军", "神臂营", "逐风骑", "朔方军", "苍狼骑"])[i],
        factionId: faction,
        cohorts: [
          {
            id: `${faction}${i}v`,
            troopType: types[i % 6],
            count: Math.floor(count * 0.3),
            training: 78,
            experience: 55,
            equipment: 85,
            engagement: 0,
          },
          {
            id: `${faction}${i}r`,
            troopType: types[i % 6],
            count: Math.ceil(count * 0.7),
            training: 62,
            experience: 18,
            equipment: 72,
            engagement: 0,
          },
        ],
        position: {
          x: faction === "sheng" ? 32 + (i % 2) * 8 : 92 + (i % 2) * 8,
          y: (scenarioId === "cangling" ? 54 : 45) + Math.floor(i / 2) * 14,
        },
        facing: faction === "sheng" ? 0 : Math.PI,
        morale: 86,
        organization: 92,
        stamina: 100,
        food: 100,
        equipmentReserve: 80,
        status: "idle",
        orders: [],
        battlesParticipated: 0,
        battlesWon: 0,
        history: [],
        initialStrength: count,
        formationStrength: count,
        lossCarry: 0,
        supplied: true,
        honors: [],
        founded: "景和元年",
      });
    }
  if (scenarioId === "dongan")
    for (const a of armies) {
      const i = Number(a.id.slice(1));
      if (i >= 6)
        a.name =
          a.factionId === "sheng"
            ? ["镇远军", "神策军"][i - 6]
            : ["鹰扬军", "龙骧军"][i - 6];
    }
  for (const a of armies)
    for (const c of a.cohorts) {
      c.battleStartCount = c.count;
      c.battleStartExperience = c.experience;
    }
  const map = makeMap(scenarioId, mapSize);
  if (mapSize !== 128)
    for (const a of armies) {
      a.position.x *= mapSize / 128;
      a.position.y *= mapSize / 128;
    }
  if (scenarioId === "cangling")
    map.facilities.find((f) => f.id === "pass")!.owner = "sheng";
  return {
    schemaVersion: 1,
    mode: "training",
    scenarioId,
    seed,
    rng: seed,
    tick: 0,
    accumulator: 0,
    map,
    armies,
    nextOrder: 0,
    difficulty: "normal",
    phase: "battle",
    result: null,
    events: [{ tick: 0, text: "诸军已就位，静候将令。" }],
    resources: {
      sheng: { food: 150000, equipment: 12000, recruits: 8000 },
      shuo: { food: 150000, equipment: 12000, recruits: 8000 },
    },
    intelligence: { sheng: {}, shuo: {} },
    aiLog: [],
    campaignIndex: 0,
    campDays: 0,
    settled: false,
  };
}

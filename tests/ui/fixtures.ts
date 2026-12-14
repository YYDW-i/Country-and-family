import { readFileSync } from "node:fs";
export function createFixture() {
  const armies = ["sheng", "shuo"].map((f, i) => ({
    id: i ? "n0" : "s0",
    name: i ? "铁浮屠" : "玄甲军",
    factionId: f,
    cohorts: [
      {
        id: f + "v",
        troopType: "heavyInfantry",
        count: 2000,
        training: 60,
        experience: 50,
        equipment: 80,
        engagement: 0,
      },
    ],
    position: { x: i ? 96 : 32, y: 60 },
    facing: 0,
    morale: 85,
    organization: 90,
    stamina: 100,
    food: 100,
    equipmentReserve: 80,
    status: "idle",
    orders: [],
    battlesParticipated: 0,
    battlesWon: 0,
    history: [],
    initialStrength: 2000,
    lossCarry: 0,
    supplied: true,
    honors: [],
    founded: "景和元年",
  }));
  return {
    schemaVersion: 0,
    scenarioId: "linchuan",
    seed: 1948,
    rng: 1948,
    tick: 0,
    accumulator: 0,
    map: JSON.parse(
      readFileSync(
        new URL("../../data/maps/linchuan.json", import.meta.url),
        "utf8",
      ),
    ),
    armies,
    nextOrder: 0,
    difficulty: "normal",
    phase: "battle",
    result: null as null | { winner: string; reason: string; tick: number },
    events: [],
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

export async function startTraining(page: import("@playwright/test").Page) {
  await page.getByRole("button", { name: "战场训练营", exact: true }).click();
  await page.getByRole("button", { name: "开始新训练", exact: true }).click();
  await page.getByRole("button", { name: "临川会战", exact: true }).click();
  await page
    .getByRole("button", { name: "完成配置，进入部署", exact: true })
    .click();
  await page.getByRole("button", { name: "开始战役", exact: true }).click();
  await page.keyboard.press("Space");
}

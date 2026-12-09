import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
const serialize = (w: unknown) => JSON.stringify(w);
function createWorld() {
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
test("胜利后整编能返回战报并继承进入下一战", async ({ page }) => {
  const w = createWorld();
  w.tick = 200;
  w.phase = "report";
  w.result = { winner: "sheng", reason: "已攻克临川城", tick: 200 };
  w.armies[0].cohorts[0].engagement = 100;
  await page.goto("/");
  await page.getByRole("button", { name: "存档卷宗", exact: true }).click();
  await page
    .locator("input[type=file]")
    .setInputFiles({
      name: "胜利.json",
      mimeType: "application/json",
      buffer: Buffer.from(serialize(w)),
    });
  await expect(page.getByRole("heading", { name: "山河告捷" })).toBeVisible();
  await page.getByRole("button", { name: "关闭面板" }).click();
  await page.getByRole("button", { name: "军营", exact: true }).click();
  await page.getByRole("button", { name: "完成整军，进入部署" }).click();
  await expect(
    page.getByRole("button", { name: "继承军团，下一战" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "继承军团，下一战" }).click();
  await expect(page.getByRole("heading", { name: "战前军营" })).toBeVisible();
  await expect(page.locator(".campaign-heading")).toContainText("苍岭之役");
});

import { test, expect } from "@playwright/test";
import { createFixture as createWorld } from "./fixtures";
const serialize = (w: unknown) => JSON.stringify(w);

test("胜利后整编能返回战报并继承进入下一战", async ({ page }) => {
  const w = createWorld();
  w.tick = 200;
  w.phase = "report";
  w.result = { winner: "sheng", reason: "已攻克临川城", tick: 200 };
  w.armies[0].cohorts[0].engagement = 100;
  await page.goto("/");
  await page.getByRole("button", { name: "战场训练营", exact: true }).click();
  await page.getByRole("button", { name: "读取存档", exact: true }).click();
  await page.locator("input[type=file]").setInputFiles({
    name: "胜利.json",
    mimeType: "application/json",
    buffer: Buffer.from(serialize(w)),
  });
  await expect(page.getByRole("heading", { name: "山河告捷" })).toBeVisible();
  await page.getByRole("button", { name: "关闭面板" }).click();
  await page.getByRole("button", { name: "军营", exact: true }).click();
  await page.getByRole("button", { name: /完成配置/ }).click();
  await expect(
    page.getByRole("button", { name: "继承军团，下一战" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "继承军团，下一战" }).click();
  await expect(page.getByRole("heading", { name: "战前军营" })).toBeVisible();
  await expect(page.locator(".campaign-heading")).toContainText("苍岭之役");
});

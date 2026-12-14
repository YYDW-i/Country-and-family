import { startTraining } from "./fixtures";
import { test, expect } from "@playwright/test";
test("选战、训练预览、部署、保存和恢复形成可用闭环", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.getByRole("button", { name: "战场训练营", exact: true }).click();
  await page.getByRole("button", { name: "开始新训练", exact: true }).click();
  await page.getByLabel("胜利方式", { exact: true }).selectOption("defend");
  await page.getByRole("button", { name: "苍岭之役", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "战前军营", exact: true }),
  ).toBeVisible();
  await page.getByLabel("玄甲军人数", { exact: true }).fill("5000");
  await page.getByLabel("玄甲军兵种", { exact: true }).selectOption("archers");
  await page.getByLabel("玄甲军老兵比例", { exact: true }).fill("60");
  await page.getByLabel("玄甲军训练度", { exact: true }).fill("90");
  await page.getByRole("button", { name: "应用配置", exact: true }).click();
  await expect(page.getByText("3,000 老兵", { exact: true })).toBeVisible();
  await page.screenshot({
    path: "test-results/V1.2-自由军营.png",
    fullPage: true,
  });
  await expect(
    page.getByRole("button", { name: "分拆", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "完成配置，进入部署", exact: true })
    .click();
  await expect(page.locator(".live-status")).toContainText("部署阶段");
  await page.getByRole("button", { name: "开始战役", exact: true }).click();
  await expect(page.locator(".live-status")).toContainText("战局进行中");
  await page.getByRole("button", { name: "存档管理" }).click();
  await page
    .locator(".save-slots>div")
    .first()
    .getByRole("button", { name: "保存", exact: true })
    .click();
  await page
    .locator(".save-slots>div")
    .first()
    .getByRole("button", { name: "读取", exact: true })
    .click();
  await expect(page.locator(".campaign-heading")).toContainText("苍岭之役");
  await expect(page.locator(".live-status")).toContainText("战局已暂停");
  await expect(page.locator("canvas")).toBeVisible();
  expect(errors).toEqual([]);
});
test("Shift多选、右键军令、编组和图层可操作且离线无外链", async ({ page }) => {
  const externals: string[] = [];
  page.on("request", (r) => {
    if (
      !r.url().startsWith("http://127.0.0.1") &&
      !r.url().startsWith("data:") &&
      !r.url().startsWith("blob:")
    )
      externals.push(r.url());
  });
  await page.goto("/");
  await startTraining(page);
  await page.locator(".army-card").nth(0).click();
  await page
    .locator(".army-card")
    .nth(1)
    .click({ modifiers: ["Shift"] });
  await expect(page.locator(".army-card.selected")).toHaveCount(2);
  await page.keyboard.press("Control+1");
  await page.locator(".army-card").nth(2).click();
  await page.keyboard.press("1");
  await expect(page.locator(".army-card.selected")).toHaveCount(2);
  const canvas = page.locator("canvas");
  await canvas.click({ position: { x: 310, y: 330 }, button: "right" });
  await page.getByRole("button", { name: "行军至此" }).click();
  await expect(page.getByRole("status")).toBeVisible();
  for (const name of [
    "控制视图",
    "补给视图",
    "情报视图",
    "地形视图",
    "军情视图",
  ])
    await page.getByTitle(name, { exact: true }).click();
  await expect(page.getByTitle("军情视图", { exact: true })).toHaveClass(
    /active/,
  );
  expect(externals).toEqual([]);
});

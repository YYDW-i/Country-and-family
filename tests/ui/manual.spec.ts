import { expect, test } from "@playwright/test";
import { startTraining, createFixture } from "./fixtures";
test("战争手册取代旧指南，章节搜索、兵种表、新溃散与支援规则可用且恢复时间", async ({
  page,
}) => {
  await page.goto("/");
  await startTraining(page);
  await expect(
    page.getByRole("button", { name: "行军指南", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "继续战役", exact: true }).click();
  await page.getByRole("button", { name: "战争手册", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "战争手册", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".live-status")).toContainText("战局已暂停");
  await page.getByRole("button", { name: "六类兵种", exact: true }).click();
  await expect(page.getByRole("table", { name: "兵种属性" })).toBeVisible();
  for (const name of [
    "轻步兵",
    "重步兵",
    "长枪兵",
    "弓弩兵",
    "轻骑兵",
    "重骑兵",
  ])
    await expect(page.getByRole("cell", { name, exact: true })).toBeVisible();
  await page.getByRole("button", { name: "溃散与集结", exact: true }).click();
  await expect(page.locator(".manual-content")).toContainText("军团初始人数");
  await expect(page.locator(".manual-content")).toContainText("组织恢复到 50");
  await expect(page.locator(".manual-content")).toContainText("士气恢复到 100");
  await page.getByLabel("搜索战争规则", { exact: true }).fill("冲锋");
  await expect(page.locator(".manual-content")).toContainText("助跑");
  await page.getByLabel("搜索战争规则", { exact: true }).fill("不存在的规则词");
  await expect(page.locator(".manual-content")).toContainText("没有找到");
  await page.getByLabel("搜索战争规则", { exact: true }).fill("");
  await page.getByRole("button", { name: "溃散与集结", exact: true }).click();
  await page.screenshot({
    path: "test-results/V1.4-战争手册.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "返回战场", exact: true }).click();
  await expect(page.locator(".live-status")).toContainText("战局进行中");
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: "战争手册", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".live-status")).toContainText("战局已暂停");
});
test("新手可将友军移近溃散部队，看到重整事件并恢复指挥", async ({ page }) => {
  const w = createFixture(),
    a = w.armies[0],
    support = structuredClone(a);
  a.status = "routed";
  a.morale = 0;
  a.organization = 0;
  support.id = "s1";
  support.name = "援军营";
  support.position = { x: 42, y: 60 };
  support.cohorts[0].id = "support-v";
  w.armies.splice(1, 0, support);
  await page.goto("/");
  await page.getByRole("button", { name: "战场训练营", exact: true }).click();
  await page.getByRole("button", { name: "读取存档", exact: true }).click();
  await page
    .locator('input[type="file"]')
    .setInputFiles({
      name: "溃散演练.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(w)),
    });
  await page.locator(".army-card").first().click();
  await expect(page.locator(".army-order-readout")).toContainText("支援");
  await expect(page.locator(".army-order-readout")).toContainText("2,000");
  await page.locator(".army-card").filter({ hasText: "援军营" }).click();
  await page.getByRole("button", { name: "行军", exact: true }).click();
  const canvas = page.locator("canvas"),
    box = (await canvas.boundingBox())!;
  const zoom = Math.min(box.width / 115, box.height / 80);
  await canvas.click({
    position: {
      x: box.width / 2 + (36 - 64) * zoom,
      y: box.height / 2 + (60 - 62) * zoom,
    },
    button: "right",
  });
  await page.getByRole("button", { name: "4×", exact: true }).click();
  await page.getByRole("button", { name: "继续战役", exact: true }).click();
  await expect(page.locator(".event-list")).toContainText("支援", {
    timeout: 20000,
  });
  await page.keyboard.press("Space");
  await page.locator(".army-card").first().click();
  await expect(page.locator(".army-card").first()).not.toContainText("溃散");
});

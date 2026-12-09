import { expect, test, type Page } from "@playwright/test";
import { createFixture } from "./fixtures";

async function load(page: Page) {
  const w = createFixture();
  const other = structuredClone(w.armies[0]);
  other.id = "s1";
  other.name = "玄甲别部";
  other.position = { x: 36, y: 60 };
  other.cohorts[0].id = "other-v";
  w.armies.splice(1, 0, other);
  await page.goto("/");
  await page.getByRole("button", { name: "战场训练营", exact: true }).click();
  await page.getByRole("button", { name: "读取存档", exact: true }).click();
  await page.locator('input[type="file"]').setInputFiles({
    name: "分合演练.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(w)),
  });
}
test("战中分离暂停、取消不改部队，配置双番号、兵员与属性后前队防御后队撤退", async ({
  page,
}) => {
  await load(page);
  await page.locator(".army-card").first().click();
  await page.getByRole("button", { name: "防御", exact: true }).click();
  await page.getByRole("button", { name: "继续战役", exact: true }).click();
  await page.getByRole("button", { name: "分离军团", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "分离军团", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".live-status")).toContainText("战局已暂停");
  await page.getByRole("button", { name: "取消分离", exact: true }).click();
  await expect(page.locator(".army-card")).toHaveCount(2);
  await expect(page.locator(".live-status")).toContainText("战局进行中");
  await page.getByRole("button", { name: "分离军团", exact: true }).click();
  await page.getByLabel("前队番号", { exact: true }).fill("玄甲前队");
  await page.getByLabel("后队番号", { exact: true }).fill("玄甲后队");
  await page.getByLabel("第1组前队人数", { exact: true }).fill("1200");
  await page.getByLabel("前队士气", { exact: true }).fill("80");
  await expect(page.locator(".reorg-summary")).toContainText("800");
  await page.screenshot({
    path: "test-results/V1.3-战中分离.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "确认分离", exact: true }).click();
  await expect(page.locator(".army-card")).toHaveCount(3);
  await expect(page.locator(".live-status")).toContainText("战局已暂停");
  await expect(
    page.locator(".army-card").filter({ hasText: "玄甲前队" }),
  ).toContainText("1,200");
  await expect(page.locator(".army-order-readout")).toContainText("防御");
  await page.locator(".army-card").filter({ hasText: "玄甲后队" }).click();
  await expect(page.locator(".army-order-readout")).toContainText("撤退");
  await expect(page.locator(".army-card.selected")).toContainText("800");
});
test("同兵种近距离合并可预览与命名，保存读取后人数和新番号保留", async ({
  page,
}) => {
  await load(page);
  await page.locator(".army-card").first().click();
  await page
    .locator(".army-card")
    .nth(1)
    .click({ modifiers: ["Shift"] });
  await page.getByRole("button", { name: "合并军团", exact: true }).click();
  await page.getByLabel("合并后番号", { exact: true }).fill("玄甲合军");
  await expect(page.locator(".reorg-summary")).toContainText("4,000");
  await page.screenshot({
    path: "test-results/V1.3-战中合并.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "确认合并", exact: true }).click();
  await expect(page.locator(".army-card")).toHaveCount(1);
  await expect(page.locator(".army-card")).toContainText("玄甲合军");
  await expect(page.locator(".army-card")).toContainText("4,000");
  await page.screenshot({
    path: "test-results/V1.3-合军战场.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "存档管理", exact: true }).click();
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
  await expect(page.locator(".army-card")).toContainText("玄甲合军");
  await expect(page.locator(".army-card")).toContainText("4,000");
});
test("分合面板约束键盘焦点，Escape取消恢复时间", async ({ page }) => {
  await load(page);
  await page.locator(".army-card").first().click();
  await page.getByRole("button", { name: "继续战役", exact: true }).click();
  await page.getByRole("button", { name: "分离军团", exact: true }).click();
  await page.keyboard.press("Tab");
  expect(
    await page.evaluate(
      () => !!document.activeElement?.closest('[role="dialog"]'),
    ),
  ).toBe(true);
  for (let i = 0; i < 20; i++) await page.keyboard.press("Tab");
  expect(
    await page.evaluate(
      () => !!document.activeElement?.closest('[role="dialog"]'),
    ),
  ).toBe(true);
  await expect(page.locator(".live-status")).toContainText("战局已暂停");
  await page.keyboard.press("Escape");
  await expect(page.locator(".live-status")).toContainText("战局进行中");
});

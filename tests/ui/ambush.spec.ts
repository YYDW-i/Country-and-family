import { expect, test, type Page } from "@playwright/test";
import { createFixture } from "./fixtures";
async function load(page: Page, enemyX = 42, hidden = false) {
  const w = createFixture();
  w.map.cells.fill("plain");
  for (let y = 57; y <= 63; y++)
    for (let x = 29; x <= 34; x++) w.map.cells[y * 128 + x] = "forest";
  w.armies[1].position = { x: enemyX, y: 60 };
  if (hidden) {
    Object.assign(w.armies[0], {
      ambush: {
        phase: "hidden",
        orderId: "hidden-order",
        progress: 100,
        expiresAt: 0,
        impactUntil: 0,
      },
      orders: [
        {
          id: "hidden-order",
          kind: "ambush",
          target: { x: 32, y: 60 },
          path: [],
          state: "active",
          issuedAt: 0,
        },
      ],
    });
    Object.assign(w.intelligence.sheng, {
      n0: {
        id: "n0",
        name: "铁浮屠",
        position: w.armies[1].position,
        facing: Math.PI,
        count: 2000,
        type: "heavyInfantry",
        seenAt: 0,
        current: true,
        level: "detailed",
        factionId: "shuo",
      },
    });
  }
  await page.goto("/");
  await page.getByRole("button", { name: "战场训练营", exact: true }).click();
  await page.getByRole("button", { name: "读取存档", exact: true }).click();
  await page.locator('input[type="file"]').setInputFiles({
    name: "伏击演练.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(w)),
  });
  await expect(page.locator("canvas")).toBeVisible();
  await page.locator(".army-card").first().click();
}
test("读入潜伏档直接点敌军不会意外现身，仍须先选择伏击", async ({ page }) => {
  await load(page, 36, true);
  await page.getByRole("button", { name: "攻击 铁浮屠", exact: true }).click();
  await expect(page.locator(".ambush-readout")).toContainText("潜伏");
  await expect(page.getByRole("status")).toContainText("伏击");
  await page.getByRole("button", { name: "伏击", exact: true }).click();
  await page.getByRole("button", { name: "攻击 铁浮屠", exact: true }).click();
  await expect(page.locator(".ambush-readout")).toContainText("侧翼");
});
test("丛林埋伏等待敌军经过，主动选择伏击后现身猛攻侧翼", async ({ page }) => {
  await load(page);
  await expect(
    page.getByRole("button", { name: "埋伏", exact: true }),
  ).toBeVisible({ timeout: 1000 });
  await page.getByRole("button", { name: "埋伏", exact: true }).click();
  await expect(page.locator(".ambush-readout")).toContainText("准备");
  await page.getByRole("button", { name: "4×", exact: true }).click();
  await page.getByRole("button", { name: "继续战役", exact: true }).click();
  await expect(page.locator(".ambush-readout")).toContainText("潜伏");
  await page.getByRole("button", { name: "伏击", exact: true }).waitFor();
  await expect(
    page.getByRole("button", { name: "伏击", exact: true }),
  ).toBeEnabled({ timeout: 15000 });
  await page.keyboard.press("Space");
  await page.screenshot({
    path: "test-results/V1.5-林地潜伏.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "伏击", exact: true }).click();
  await page.getByRole("button", { name: "攻击 铁浮屠", exact: true }).click();
  await expect(page.locator(".army-order-readout")).toContainText("铁浮屠");
  await expect(page.locator(".ambush-readout")).toContainText("侧翼");
  await page.getByRole("button", { name: "继续战役", exact: true }).click();
  await expect(page.locator(".ambush-readout")).toContainText("突袭×1.30", {
    timeout: 20000,
  });
  await page.keyboard.press("Space");
  await page.screenshot({
    path: "test-results/V1.5-主动侧翼伏击.png",
    fullPage: true,
  });
  await expect(page.locator(".event-list")).toContainText("现身伏击");
});
test("潜伏状态可存读档，取消后恢复原地防御，手册列出埋伏规则", async ({
  page,
}) => {
  await load(page, 80);
  await page.getByRole("button", { name: "埋伏", exact: true }).click();
  await page.getByRole("button", { name: "4×", exact: true }).click();
  await page.getByRole("button", { name: "继续战役", exact: true }).click();
  await expect(page.locator(".ambush-readout")).toContainText("潜伏");
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: "存档管理", exact: true }).click();
  const slot = page.locator(".save-slots>div").first();
  await slot.getByRole("button", { name: "保存", exact: true }).click();
  await slot.getByRole("button", { name: "读取", exact: true }).click();
  await expect(page.locator(".ambush-readout")).toContainText("潜伏");
  await expect(
    page.getByRole("button", { name: "伏击", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "取消埋伏", exact: true }).click();
  await expect(page.locator(".army-order-readout")).toContainText("防御");
  await expect(page.locator(".ambush-readout")).toHaveCount(0);
  await page.getByRole("button", { name: "战争手册", exact: true }).click();
  await page.getByRole("button", { name: "地形埋伏", exact: true }).click();
  await expect(page.locator(".manual-content")).toContainText("突袭伤害×1.30");
});

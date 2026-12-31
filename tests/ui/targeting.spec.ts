import { test, expect, type Page } from "@playwright/test";
import { createFixture } from "./fixtures";
test("双方无需手动指定就自动接敌，防御指令明确保持原地", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await loadBattle(page);
  await page.getByRole("button", { name: "4×", exact: true }).click();
  await page.getByRole("button", { name: "继续战役", exact: true }).click();
  await expect(page.locator(".army-order-readout")).toContainText(
    "自动进攻 → 神臂营",
  );
  await expect(
    page.getByRole("button", { name: "攻击 神臂营", exact: true }),
  ).not.toContainText("2,000", { timeout: 15000 });
  await expect(page.locator(".army-card").first()).not.toContainText("2,000");
  await page.keyboard.press("Space");
  await page.screenshot({
    path: "test-results/V1.2-自动接敌与分散站位.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "防御", exact: true }).click();
  await expect(page.locator(".army-order-readout")).toContainText(
    "当前军令：防御",
  );
  await expect(page.locator(".army-order-readout")).toContainText("方阵");
  expect(errors).toEqual([]);
});
async function loadBattle(page: Page) {
  const w = createFixture(),
    a = w.armies[0],
    b = w.armies[1];
  b.position = { x: 38, y: 60 };
  b.name = "神臂营";
  b.cohorts[0].troopType = "archers";
  const cavalry = structuredClone(a);
  cavalry.id = "s3";
  cavalry.name = "骁骑营";
  cavalry.position = { x: 40, y: 75 };
  cavalry.cohorts[0].id = "sheng-cav";
  cavalry.cohorts[0].troopType = "lightCavalry";
  const other = structuredClone(b);
  other.id = "n1";
  other.name = "北府军";
  other.position = { x: 50, y: 75 };
  other.cohorts[0].id = "shuo-other";
  other.cohorts[0].troopType = "heavyInfantry";
  w.armies = [a, cavalry, b, other];
  Object.assign(
    w.intelligence.sheng,
    Object.fromEntries(
      [b, other].map((c) => [
        c.id,
        {
          id: c.id,
          name: c.name,
          position: c.position,
          facing: Math.PI,
          count: 2000,
          maxCount: 2000,
          type: c.cohorts[0].troopType,
          seenAt: 0,
          level: "detailed",
          current: true,
          factionId: "shuo",
        },
      ]),
    ),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "战场训练营", exact: true }).click();
  await page.getByRole("button", { name: "读取存档", exact: true }).click();
  await page.locator("input[type=file]").setInputFiles({
    name: "战场.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(w)),
  });
  await expect(page.locator(".modal")).not.toBeVisible();
  await expect(page.locator("canvas")).toBeVisible();
}
test("地图军团与侧栏相互指示，滚轮切换远景兵力条和近景人数", async ({
  page,
}) => {
  await loadBattle(page);
  const canvas = page.locator(".battle-canvas canvas"),
    box = (await canvas.boundingBox())!;
  const zoom = Math.min(box.width / (128 * 0.9), box.height / (128 * 0.63));
  const x = box.x + box.width / 2 + (38 - 64) * zoom,
    y = box.y + box.height / 2 + (60 - 62) * zoom;
  await page.mouse.move(x, y);
  const enemy = page.getByRole("button", { name: "攻击 神臂营", exact: true });
  await expect(enemy).toHaveAttribute("data-pointed", "true");
  await page.mouse.wheel(0, -900);
  await expect(canvas).toHaveAttribute("aria-description", /近景/);
  await enemy.hover();
  await page.waitForTimeout(250);
  await page.screenshot({ path: "test-results/duel317-near.png" });
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, 1450);
  await expect(canvas).toHaveAttribute("aria-description", /远景/);
  await page.mouse.move(1, 1);
  await page.screenshot({ path: "test-results/duel317-far.png" });
});
test("点击地图敌军锁定具体目标，切换军团保持独立军令，双方兵力下降", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await loadBattle(page);
  await page.getByRole("button", { name: "进攻", exact: true }).click();
  const canvas = page.locator("canvas"),
    box = (await canvas.boundingBox())!,
    zoom = Math.min(box.width / 115, box.height / 80);
  await canvas.click({
    position: {
      x: box.width / 2 + (38 - 64) * zoom,
      y: box.height / 2 + (60 - 62) * zoom,
    },
  });
  await expect(page.locator(".army-order-readout")).toContainText(
    "进攻 → 神臂营",
  );
  await page.locator(".army-card").nth(1).click();
  await expect(
    page.getByRole("button", { name: "行军", exact: true }),
  ).toHaveClass(/active/);
  await page.getByRole("button", { name: "冲锋", exact: true }).click();
  await page.getByRole("button", { name: "攻击 北府军", exact: true }).click();
  await expect(page.locator(".army-order-readout")).toContainText(
    "冲锋 → 北府军",
  );
  await page.locator(".army-card").first().click();
  await expect(
    page.getByRole("button", { name: "进攻", exact: true }),
  ).toHaveClass(/active/);
  await expect(page.locator(".army-order-readout")).toContainText(
    "进攻 → 神臂营",
  );
  await page.getByRole("button", { name: "4×", exact: true }).click();
  await page.getByRole("button", { name: "继续战役", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "攻击 神臂营", exact: true }),
  ).not.toContainText("2,000", { timeout: 15000 });
  await expect(page.locator(".army-card").first()).not.toContainText("2,000");
  await page.keyboard.press("Space");
  await page.screenshot({
    path: "test-results/V1.1-指挥与兵力条.png",
    fullPage: true,
  });
  expect(errors).toEqual([]);
});
test("拖空地平移不取消选择，Shift拖框多选，方阵说明明确", async ({ page }) => {
  await loadBattle(page);
  const canvas = page.locator("canvas"),
    box = (await canvas.boundingBox())!;
  const before = await canvas.screenshot();
  await page.mouse.move(box.x + box.width * 0.82, box.y + box.height * 0.24);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.9, box.y + box.height * 0.35, {
    steps: 12,
  });
  await page.mouse.up();
  await expect(page.locator(".army-card.selected")).toHaveCount(1);
  expect((await canvas.screenshot()).equals(before)).toBe(false);
  await page.getByTitle("重置镜头", { exact: true }).click();
  const zoom = Math.min(box.width / 115, box.height / 80),
    point = (x: number, y: number) => ({
      x: box.x + box.width / 2 + (x - 64) * zoom,
      y: box.y + box.height / 2 + (y - 62) * zoom,
    });
  const from = point(25, 52),
    to = point(44, 80);
  await page.keyboard.down("Shift");
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await expect(page.locator(".army-card.selected")).toHaveCount(2);
  await page.locator(".army-card").first().click();
  await page.getByRole("button", { name: "防御", exact: true }).click();
  await expect(page.locator(".army-order-readout")).toContainText(
    "步兵防御方阵 · 防御×1.50",
  );
});

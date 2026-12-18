import { expect, test } from "@playwright/test";
import { startTraining, createFixture } from "./fixtures";
import type { World } from "../../src/core/types";

test("全图无选军筑垒，撤销不扣钱，拖动开工，预算招募", async ({ page }) => {
  test.setTimeout(60000);
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await startTraining(page);
  const canvas = page.locator("canvas");
  const box = (await canvas.boundingBox())!;
  const p = {
    x: Math.round(box.width * 0.7),
    y: Math.round(box.height * 0.49),
  };
  const x = box.x + p.x,
    y = box.y + p.y;
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, -1080);
  await canvas.click({ position: p });
  await expect(page.locator(".army-card.selected")).toHaveCount(0);
  async function begin() {
    await canvas.click({ button: "right", position: p });
    await page.getByRole("button", { name: /修筑工事/ }).click();
    await expect(page.locator(".fort-editor")).toBeVisible();
  }
  await begin();
  await page.keyboard.press("Escape");
  await expect(page.locator(".fort-editor")).toHaveCount(0);
  await expect(page.locator(".funds b")).toHaveText("1,000 钱");
  await begin();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 80, y - 58, { steps: 10 });
  await page
    .locator(".map-viewport")
    .screenshot({ path: "test-results/v25-fort.png" });
  await page.mouse.up();
  await expect(page.locator(".funds b")).toHaveText("880 钱");
  await button("4×").click();
  await button("继续战役").click();
  await expect(page.locator(".event-list")).toContainText("完工，沿线", {
    timeout: 20000,
  });
  await button("暂停战役").click();
  await canvas.click({ button: "right", position: p });
  await expect(page.locator(".field-menu")).toContainText("已完工");
  await page.keyboard.press("Escape");
  await page.locator(".army-card").first().click();
  await button("大本营").click();
  await page.getByLabel("招募兵种").selectOption("heavyCavalry");
  const input = page.getByLabel("招募人数");
  await page.getByRole("button", { name: /最多.*人/ }).click();
  expect(await input.inputValue()).toBe(await input.getAttribute("max"));
  await input.fill("100001");
  await expect(page.locator(".levy-confirm")).toBeDisabled();
  await input.fill("1250");
  await expect(page.locator(".levy-confirm")).toContainText("375 钱");
  await page
    .getByRole("dialog")
    .screenshot({ path: "test-results/v25-recruit.png" });
  await page.locator(".levy-confirm").click();
  await expect(page.locator(".army-card.selected")).toContainText("1,250");
  await expect(page.locator(".army-card.selected")).toContainText("重骑兵");
  expect(errors).toEqual([]);
});

test("战场可见断粮溃散、营防损耗和工事耐久", async ({ page }) => {
  test.setTimeout(45000);
  const w = createFixture() as unknown as World;
  w.training = { victory: "annihilate", limit: 43200, target: "" };
  for (const a of w.armies) a.food = (a.food * 4) / 100;
  w.economy = {
    rations: { capacity: 4, load: 0.5, price: 10 },
    accounts: {
      sheng: { money: 1000, income: 60 },
      shuo: { money: 0, income: 0 },
    },
    bases: {
      sheng: { hp: 1200, capturedIncome: 0 },
      shuo: { hp: 1200, capturedIncome: 0 },
    },
    forts: [],
    routes: {},
    convoys: [],
  };
  const [a, b] = w.armies;
  a.position = { x: 92, y: 60 };
  b.position = { x: 100, y: 60 };
  b.food = 0.001;
  w.economy.forts.push({
    position: { x: 89, y: 68 },
    angle: -0.39,
    progress: 120,
    hp: 260,
    factionId: "sheng",
  });
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("战场训练营").click();
  await button("读取存档").click();
  await page.locator("input[type=file]").setInputFiles({
    name: "攻营演练.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(w)),
  });
  await page.locator(".mini-map button").click();
  await button("防御").click();
  await button("4×").click();
  await button("继续战役").click();
  await expect(page.locator(".enemy-target")).toContainText("断粮", {
    timeout: 10000,
  });
  await expect(page.locator(".enemy-state")).toContainText("溃散");
  const box = (await page.locator("canvas").boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -1200);
  await expect(page.locator(".enemy-vitals")).toContainText(/士气 [56]\d/, {
    timeout: 15000,
  });
  await button("暂停战役").click();
  await expect(page.getByRole("status")).toHaveCount(0);
  await page.screenshot({ path: "test-results/v25-siege.png" });
  await button("继续战役").click();
  await expect(page.locator(".event-list")).toContainText(
    "须进驻据点所在格才能占领",
    {
      timeout: 22000,
    },
  );
  await button("攻打敌营").click();
  await expect(page.locator(".event-list")).toContainText(
    "临川城已由大晟控制",
    { timeout: 10000 },
  );
  await expect(button("攻打敌营")).toHaveCount(0);
});

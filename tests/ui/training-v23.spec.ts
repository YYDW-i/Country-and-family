import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import type { World } from "../../src/core/types";
import { createFixture } from "./fixtures";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function checkLayout(page: Page) {
  const sizes = await page.evaluate(() => {
    const rect = (selector: string) =>
      document.querySelector(selector)!.getBoundingClientRect();
    const panels = [
      ".roster",
      ".intel-panel",
      ".army-order-readout",
      ".command-panel",
      ".map-section",
    ];
    return {
      inside: panels.every(
        (selector) =>
          rect(selector).bottom <= window.innerHeight + 1 &&
          rect(selector).right <= window.innerWidth + 1,
      ),
      commands:
        rect(".help-button").bottom <= rect(".army-order-readout").top + 1,
      intel: rect(".enemy-list").bottom <= rect(".journal").top + 1,
      screen: rect(".army-list").height > 75 && rect(".enemy-list").height > 50,
    };
  });
  expect(sizes).toEqual({
    inside: true,
    commands: true,
    intel: true,
    screen: true,
  });
}

test("双边配置、粮道、筑垒、招募和战局读回", async ({ page }) => {
  test.setTimeout(60000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await button(page, "战场训练营").click();
  await button(page, "开始新训练").click();
  await expect(button(page, "红军长征 · 大地图历史战役")).toBeVisible();
  await page.getByLabel("胜利方式").selectOption("annihilate");
  await page.screenshot({ path: "test-results/V2.3-剧本.png" });
  await button(page, "临川会战").click();
  await page.getByLabel("我方初始金钱").fill("777");
  await page.getByLabel("我方收入").fill("0");
  await page.getByLabel("敌方初始金钱").fill("333");
  await page.getByLabel("敌方收入").fill("19");
  await button(page, "敌方军团").click();
  await page.getByLabel("铁浮屠人数").fill("7300");
  await page.getByLabel("铁浮屠训练度").fill("82");
  await page.getByLabel("铁浮屠兵种").selectOption("archers");
  await button(page, "我方军团").click();
  await page.getByLabel("玄甲军人数").fill("3900");
  await button(page, "敌方军团").click();
  await expect(page.getByLabel("铁浮屠人数")).toHaveValue("7300");
  await page.screenshot({ path: "test-results/V2.3-双边配置.png" });
  await button(page, "完成配置，进入部署").click();
  await button(page, "开始战役").click();
  await page.waitForFunction(
    () =>
      !document.querySelector(".live-status")?.textContent?.includes("06:00"),
  );
  await button(page, "暂停战役").click();
  await expect(page.locator(".funds")).toContainText("777");
  await expect(page.locator(".mission-title")).toContainText("全歼");
  await page.locator(".mini-map button").click();
  const canvas = page.locator("canvas");
  const box = (await canvas.boundingBox())!;
  const position = { x: box.width / 2 + 2, y: box.height / 2 + 2 };
  await canvas.click({ button: "right", position });
  await page.getByRole("button", { name: /修筑工事/ }).click();
  await expect(page.locator(".fort-editor")).toBeVisible();
  await expect(page.locator(".funds")).toContainText("777");
  await page.mouse.move(box.x + position.x, box.y + position.y);
  await page.mouse.down();
  await page.mouse.move(box.x + position.x + 83, box.y + position.y - 54, {
    steps: 6,
  });
  await page.mouse.up();
  await expect(page.locator(".funds")).toContainText("657");
  await button(page, "规划粮道").click();
  await canvas.click({ position });
  await expect(page.locator(".route-editor")).toContainText("1/8");
  await button(page, "保存粮道").click();
  await expect(page.locator(".supply-dock")).toContainText("1 个途经点");
  await page.locator(".army-card").nth(1).click();
  await expect(page.locator(".supply-dock")).toContainText("自动粮道");
  await page.locator(".army-card").first().click();
  await page.getByRole("button", { name: /发车 20/ }).click();
  await expect(page.locator(".supply-dock")).toContainText("在途");
  await expect(page.locator(".funds")).toContainText("637");
  await checkLayout(page);
  await page.screenshot({ path: "test-results/V2.3-补给.png" });
  await button(page, "大本营").click();
  await page.getByLabel("招募兵种").selectOption("heavyCavalry");
  await page.getByRole("button", { name: /招募 500 人/ }).click();
  await expect(page.locator(".army-card.selected")).toContainText("重骑兵");
  await expect(page.locator(".funds")).toContainText("487");
  await page.setViewportSize({ width: 1120, height: 700 });
  await checkLayout(page);
  await page.screenshot({ path: "test-results/V2.3-小屏.png" });
  await button(page, "存档管理").click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    button(page, "导出存档文件").click(),
  ]);
  const data = readFileSync(await download.path());
  const w: World = JSON.parse(JSON.parse(data.toString()).payload);
  expect(w.training?.victory).toBe("annihilate");
  expect(w.economy?.accounts.sheng).toEqual({ money: 487, income: 0 });
  expect(w.economy?.accounts.shuo.income).toBe(19);
  expect(w.economy?.forts).toHaveLength(1);
  expect(w.economy?.forts[0].angle).toBeCloseTo(Math.atan2(-54, 83), 1);
  expect(w.economy?.convoys).toHaveLength(1);
  expect(w.economy?.routes.s0).toHaveLength(1);
  const enemy = w.armies.find((a) => a.id === "n0")!;
  expect(enemy.cohorts[0].troopType).toBe("archers");
  expect(enemy.cohorts[0].training).toBe(82);
  expect(enemy.initialStrength).toBe(7300);
  await page.locator("input[type=file]").setInputFiles({
    name: "新训练.json",
    mimeType: "application/json",
    buffer: data,
  });
  await expect(page.locator(".supply-dock")).toContainText("在途");
  await expect(page.locator(".army-card")).toHaveCount(7);
  expect(errors).toEqual([]);
});

test("交战敌军在右栏标明溃散，侧击加成出现在地图左上", async ({ page }) => {
  const w = createFixture() as unknown as World;
  const own = w.armies[0],
    enemy = w.armies[1];
  w.tick = 20;
  own.combat = {
    tick: 20,
    targetArmyId: enemy.id,
    targetName: enemy.name,
    direction: "flank",
    directionMultiplier: 1.12,
    chargeMultiplier: 1,
    defenseMultiplier: 1,
    incoming: 0,
    outgoing: 2,
  };
  w.intelligence.sheng[enemy.id] = {
    id: enemy.id,
    name: enemy.name,
    status: "routed",
    current: true,
    level: "detailed",
    seenAt: 20,
    position: enemy.position,
    facing: 0,
    count: 100,
    type: "lightInfantry",
    morale: 8,
    organization: 5,
    factionId: "shuo",
  };
  await page.goto("/");
  await button(page, "战场训练营").click();
  await button(page, "读取存档").click();
  await page.locator("input[type=file]").setInputFiles({
    name: "敌情.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(w)),
  });
  await expect(page.locator(".enemy-state")).toContainText("溃散");
  await expect(page.locator(".battle-feed")).toContainText("+12%");
  await expect(page.locator(".battle-feed")).toContainText(own.name);
  await expect(page.locator(".battle-feed")).toContainText(enemy.name);
  await checkLayout(page);
  await page.screenshot({ path: "test-results/V2.3-交战情报.png" });
});

test("断粮不可用军费直接重整，友军送粮后可重整且不能透支", async ({ page }) => {
  const w = createFixture() as unknown as World;
  const own = w.armies[0],
    donor = structuredClone(own);
  donor.id = "s1";
  donor.cohorts[0].id = "s1-v";
  donor.name = "援军营";
  donor.position = { x: 36, y: 60 };
  w.armies.push(donor);
  own.status = "routed";
  own.food = own.morale = own.organization = 0;
  own.supplied = false;
  w.training = { victory: "capture", target: "city", limit: 20160 };
  for (const a of w.armies) a.food = (a.food * 4) / 100;
  w.economy = {
    rations: { capacity: 4, load: 0.5, price: 10 },
    bases: {
      sheng: { hp: 1200, capturedIncome: 0 },
      shuo: { hp: 1200, capturedIncome: 0 },
    },
    accounts: {
      sheng: { money: 60, income: 0 },
      shuo: { money: 0, income: 0 },
    },
    routes: {},
    convoys: [],
    forts: [],
  };
  await page.goto("/");
  await button(page, "战场训练营").click();
  await button(page, "读取存档").click();
  await page.locator("input[type=file]").setInputFiles({
    name: "调粮演练.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(w)),
  });
  await expect(page.locator(".army-order-readout")).toContainText("断粮溃散");
  await button(page, "大本营").click();
  await button(page, "军团重整 · 60 钱").click();
  await expect(page.getByRole("status")).toContainText("断粮须先");
  await expect(page.locator(".funds")).toContainText("60 钱");
  await button(page, "援军营 送粮 → 玄甲军").click();
  await expect(page.locator(".army-card.selected")).toContainText("待命");
  await expect(page.locator(".supply-dock")).toContainText("1.2 天");
  await button(page, "大本营").click();
  await button(page, "军团重整 · 60 钱").click();
  await expect(page.locator(".funds b")).toHaveText("0 钱");
  await expect(page.locator(".metric").first()).toContainText("100");
  await button(page, "大本营").click();
  await expect(page.locator(".levy-confirm")).toBeDisabled();
  await expect(page.locator(".hq-panel")).toContainText("军费不足");
  await expect(page.locator(".army-card")).toHaveCount(2);
});

import { expect, test, type Page } from "@playwright/test";
import type { World } from "../../src/core/types";
import { createFixture } from "./fixtures";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

test("军费预览、重选地图、关闭按钮及再次进入军营都不把每时20重置为60", async ({
  page,
}) => {
  await page.goto("/");
  for (const name of ["战场训练营", "单机模式", "临川会战"])
    await button(page, name).click();
  await page.getByLabel("我方收入").fill("20");
  await page.getByLabel("敌方收入").fill("0");
  await page.getByLabel("军费用途").selectOption("routed");
  await expect(page.locator(".funds")).toContainText("每时 +20");
  await button(page, "重选剧本").click();
  await button(page, "临川会战").click();
  await expect(page.getByLabel("我方收入")).toHaveValue("20");
  await expect(page.getByLabel("敌方收入")).toHaveValue("0");
  await expect(page.getByLabel("军费用途")).toHaveValue("routed");
  await button(page, "关闭面板").click();
  await expect(page.locator(".funds")).toContainText("每时 +20");
  await button(page, "军营").click();
  await expect(page.getByLabel("我方收入")).toHaveValue("20");
  await button(page, "完成配置，进入部署").click();
  await button(page, "开始战役").click();
  await expect(page.locator(".funds")).toContainText("1,020 钱", {
    timeout: 12000,
  });
  await button(page, "大本营").click();
  await expect(page.locator(".hq-panel")).toContainText("每游戏小时收入 20 钱");
  await expect(page.locator(".levy-confirm")).toBeDisabled();
  await expect(page.getByLabel("招募兵种")).toHaveCount(0);
});

test("长征按每章时限及军费设置进入部署，开战后可直接下达攻驻命令", async ({
  page,
}) => {
  await page.goto("/");
  for (const name of ["战场训练营", "单机模式", "红军长征 · 大地图历史战役"])
    await button(page, name).click();
  await page.getByLabel("每章时限").fill("0");
  await expect(button(page, "从瑞金启程")).toBeDisabled();
  await page.getByLabel("每章时限").fill("12");
  await page.getByLabel("军费用途").selectOption("routed");
  await page.getByLabel("我方收入").fill("20");
  await button(page, "从瑞金启程").click();
  await expect(page.locator(".deployment-note")).toContainText("集结圈");
  await expect(page.locator(".objective-scroll")).toContainText("288 时");
  await expect(page.locator(".funds")).toContainText("每时 +20");
  await button(page, "开始战役").click();
  await page.keyboard.press("Space");
  await button(page, "攻打目标").click();
  await expect(page.locator(".army-order-readout")).toContainText(
    "贡江南岸转移区",
  );
  await button(page, "大本营").click();
  await expect(page.locator(".hq-panel")).toContainText("归营溃兵 0 人");
  await expect(page.locator(".hq-panel")).not.toContainText("军团重整");
});

test("战场溃兵可选数量付费归队，面板同步剩余兵源和军费", async ({ page }) => {
  const w = createFixture() as unknown as World;
  for (const a of w.armies) a.food = 4;
  const a = w.armies[0];
  a.status = "routed";
  a.morale = 0;
  a.cohorts[0].battleStartCount = 2000;
  a.cohorts[0].count = 201;
  w.training = { victory: "capture", target: "city", limit: 20160 };
  w.economy = {
    recruitment: "routed",
    rations: { capacity: 4, load: 0.5, price: 10 },
    bases: {
      sheng: { hp: 1200, capturedIncome: 0 },
      shuo: { hp: 1200, capturedIncome: 0 },
    },
    accounts: {
      sheng: { money: 150, income: 0 },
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
    name: "归队.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(w)),
  });
  await button(page, "继续战役").click();
  await expect(page.locator(".supply-dock")).toContainText("收拢溃兵 100");
  await button(page, "大本营").click();
  await expect(page.locator(".levy-confirm")).toContainText("100 人 · 150 钱");
  await page.getByLabel("收拢人数").fill("101");
  await expect(page.locator(".levy-confirm")).toBeDisabled();
  await page.getByLabel("收拢人数").fill("10");
  await button(page, "收拢 10 人 · 15 钱").click();
  await expect(page.locator(".funds b")).toHaveText("135 钱");
  await expect(page.locator(".supply-dock")).toContainText("收拢溃兵 90");
  await button(page, "大本营").click();
  await button(page, "收拢 90 人 · 135 钱").click();
  await expect(page.locator(".funds b")).toHaveText("0 钱");
  await expect(page.locator(".supply-dock")).toContainText("收拢溃兵 0");
  await expect(page.locator(".roster-summary")).toContainText("100");
});

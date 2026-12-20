import { createFixture } from "./fixtures";
import { test, expect, type Page } from "@playwright/test";
const btn = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function open(p: Page) {
  await p.goto("/");
  for (const n of ["战场训练营", "单机模式"]) await btn(p, n).click();
  await p.getByLabel("战场规模").selectOption("128");
}
test("设置每时20后关闭军营不丢配置，实收20", async ({ page: p }) => {
  await open(p);
  await btn(p, "临川会战").click();
  await p.getByLabel("我方收入").fill("20");
  await p.keyboard.press("Escape");
  await expect(p.locator(".funds")).toContainText("每时 +20");
  await btn(p, "开始战役").click();
  await expect(p.locator(".funds")).toContainText("1,020 钱", {
    timeout: 10000,
  });
});
test("直接部署和应用配置均按自定义收入结算", async ({ page: p }) => {
  await open(p);
  await p.getByLabel("胜利方式").selectOption("defend");
  await expect(p.getByLabel("战役时限")).toHaveValue("10");
  await p.getByLabel("战役时限").fill("0");
  await expect(btn(p, "临川会战")).toBeDisabled();
  await p.getByLabel("战役时限").fill("18");
  await p.screenshot({ path: "test-results/V31-limits.png" });
  await btn(p, "临川会战").click();
  await p.getByLabel("我方收入").fill("20");
  await btn(p, "应用配置").click();
  await btn(p, "完成配置，进入部署").click();
  await expect(p.locator(".mission-title")).toContainText("18日");
  await expect(p.locator(".funds")).toContainText("每时 +20");
  await btn(p, "开始战役").click();
  await expect(p.locator(".funds")).toContainText("1,020 钱", {
    timeout: 10000,
  });
});
test("实战弓阵齐射与骑兵助跑，暂停冻结飞行和骑姿", async ({ page: p }) => {
  await p.setViewportSize({ width: 1660, height: 1020 });
  const w = createFixture(),
    [a, b] = w.armies;
  const unit = (
    model: typeof a,
    id: string,
    name: string,
    type: string,
    x: number,
    y: number,
  ) => {
    const u = structuredClone(model);
    u.id = id;
    u.name = name;
    u.position = { x, y };
    u.cohorts[0].troopType = type;
    u.cohorts[0].id = id + "0";
    u.facing = model === b ? Math.PI : 0;
    return u;
  };
  w.armies = [
    unit(a, "s0", "穿云营", "archers", 49, 58),
    unit(a, "s3", "虎贲骑", "heavyCavalry", 47, 65),
    unit(b, "n0", "北府军", "spearmen", 60, 58),
    unit(b, "n1", "逐风骑", "lightCavalry", 61, 65),
  ];
  await p.goto("/");
  for (const n of ["战场训练营", "读取存档"]) await btn(p, n).click();
  await p.locator("input[type=file]").setInputFiles({
    name: "演练.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(w)),
  });
  const canvas = p.locator(".battle-canvas canvas");
  await expect(canvas).toBeVisible();
  await p.waitForTimeout(500);
  await p.evaluate(() => {
    window.dispatchEvent(new CustomEvent("battle-camera", { detail: 8 }));
    window.dispatchEvent(
      new CustomEvent("battle-camera", { detail: { x: 55.4, y: 60.5 } }),
    );
  });
  await btn(p, "继续战役").click();
  await expect(p.locator(".army-order-readout")).toContainText("万箭齐发");
  await p.waitForTimeout(210);
  await p.screenshot({ path: "test-results/V31-volley.png" });
  await expect(
    p.locator(".army-card").filter({ hasText: "虎贲骑" }),
  ).toBeVisible();
  await p.locator(".army-card").filter({ hasText: "虎贲骑" }).click();
  await expect(p.locator(".army-order-readout")).toContainText("冲锋助跑", {
    timeout: 9000,
  });
  await p.screenshot({ path: "test-results/V31-riders.png" });
  await p.keyboard.press("Space");
  await p.waitForTimeout(300);
  const t = await p.locator(".live-status").innerText();
  const still = await canvas.screenshot();
  await p.waitForTimeout(350);
  expect(await p.locator(".live-status").innerText()).toBe(t);
  expect((await canvas.screenshot()).equals(still)).toBeTruthy();
});
test("右键己方营寨下令进驻", async ({ page: p }) => {
  await open(p);
  await btn(p, "临川会战").click();
  await btn(p, "完成配置，进入部署").click();
  await btn(p, "开始战役").click();
  await btn(p, "暂停战役").click();
  const board = p.locator(".battle-canvas canvas");
  await expect(board).toBeVisible();
  await p.waitForTimeout(450);
  await p.evaluate(() => {
    window.dispatchEvent(
      new CustomEvent("battle-camera", { detail: { x: 23, y: 70 } }),
    );
  });
  await p.waitForTimeout(150);
  await board.click({ button: "right" });
  const order = p.getByRole("button", { name: /^进驻/ });
  await expect(order).toBeVisible();
  await p.screenshot({ path: "test-results/V31-garrison.png" });
  await order.click();
  await expect(p.locator(".army-order-readout")).toContainText("进驻");
});

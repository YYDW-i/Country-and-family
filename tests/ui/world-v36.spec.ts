import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const btn = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
async function start(page: Page) {
  await page.goto("/");
  await btn(page, "战场训练营").click();
  await btn(page, "世界模式").click();
  await btn(page, "执掌蜀汉，开创新局").click();
}
async function deploy(page: Page, routed = false) {
  await start(page);
  await btn(page, "魏 · 长安").click();
  await btn(page, "出兵长安 · 200 金").click();
  if (routed) await page.getByLabel("军费用途").selectOption("routed");
  await btn(page, "完成配置，进入部署").click();
  await btn(page, "开始战役").click();
  await btn(page, "暂停战役").click();
}

test("三国战役保留右键修筑入口，开工后扣除军费", async ({ page }) => {
  await deploy(page);
  const canvas = page.getByRole("application", { name: /战场地图/ });
  const box = (await canvas.boundingBox())!;
  const position = { x: box.width * 0.38, y: box.height * 0.49 };
  await canvas.click({ button: "right", position });
  await page.getByRole("button", { name: /修筑工事/ }).click({ timeout: 3000 });
  await canvas.click({ position });
  await expect(page.locator(".funds b")).toHaveText("730 钱");
  await btn(page, "存档管理").click();
  await page
    .locator(".save-slots > div")
    .first()
    .getByRole("button", { name: "保存", exact: true })
    .click();
  await expect(page.locator(".save-slots")).toContainText("长安攻夺战");
  await page.reload();
  await btn(page, "战场训练营").click();
  await btn(page, "世界模式").click();
  await btn(page, "存档管理").click({ timeout: 4000 });
  await btn(page, "战场卷宗").click();
  await btn(page, "读取").click();
  await expect(page.getByRole("heading", { name: /长安攻夺战/ })).toBeVisible();
  await expect(page.locator(".funds b")).toHaveText("730 钱");
  await canvas.click({ button: "right", position });
  await expect(page.locator(".field-menu")).toContainText("施工");
});

test("三国收拢模式可从筑垒按钮选址，取消不扣钱，拖动定向后只扣一次", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1120, height: 720 });
  await deploy(page, true);
  const build = btn(page, "筑垒");
  await expect(build).toBeEnabled({ timeout: 2000 });
  await build.click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".funds b")).toHaveText("850 钱");
  await build.click();
  const canvas = page.getByRole("application", { name: /战场地图/ });
  const box = (await canvas.boundingBox())!;
  const x = box.x + box.width * 0.38,
    y = box.y + box.height * 0.49;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 65, y - 43, { steps: 8 });
  await page.screenshot({ path: "test-results/v36-fort.png" });
  await page.mouse.up();
  await expect(page.locator(".funds b")).toHaveText("730 钱");
  await expect(page.locator(".fort-editor")).toHaveCount(0);
  await btn(page, "大本营").click();
  await expect(page.getByLabel("招募兵种")).toHaveCount(0);
  await expect(page.locator(".hq-panel")).toContainText("归营溃兵");
});

test("天下图手动存档、覆盖与取消、读回盟约和府库，独立于自动进度", async ({
  page,
}) => {
  const b = (name: string) => btn(page, name);
  await start(page);
  await b("会盟").click();
  await b("合兵共伐 · 240 金").last().click();
  await b("存档管理").click({ timeout: 2500 });
  const slot = page.locator(".realm-slots > div").first();
  await slot.getByRole("button", { name: "保存", exact: true }).click();
  await expect(slot).toContainText("蜀汉");
  await expect(slot).toContainText("860");
  await page.keyboard.press("Escape");
  await b("毁盟 · 声望 −25").click();
  await b("确认毁盟").click();
  await b("存档管理").click();
  await slot.getByRole("button", { name: "保存", exact: true }).click();
  await b("取消").click();
  await expect(slot).toContainText("合兵共伐");
  await page.reload();
  await b("战场训练营").click();
  await b("世界模式").click();
  await b("存档管理").click();
  await page.screenshot({ path: "test-results/v36-realm.png" });
  await slot.getByRole("button", { name: "读取", exact: true }).click();
  await b("确认读取").click();
  await b("会盟").click();
  await expect(page.locator(".treasury")).toContainText("860");
  await expect(page.locator(".treasury")).toContainText("声望 35");
  await expect(page.locator(".world-content")).toContainText("蜀汉、孙吴");
  await b("存档管理").click();
  await slot.getByRole("button", { name: "删除" }).click();
  await b("确认删除").click();
  await expect(slot).toContainText("空白卷宗");
  await page.keyboard.press("Escape");
  await page.reload();
  await b("战场训练营").click();
  await b("世界模式").click();
  await page.getByRole("button", { name: /继续蜀汉/ }).click();
  await b("会盟").click();
  await expect(page.locator(".world-content")).toContainText("蜀汉、孙吴");
});

test("跨局导出和导入天下图，拒绝坏档且保留原手动档", async ({ page }) => {
  const b = (name: string) => btn(page, name);
  await page.setViewportSize({ width: 1120, height: 720 });
  await start(page);
  await b("存档管理").click({ timeout: 4000 });
  const slot = page.locator(".realm-slots > div").nth(1);
  const save = slot.getByRole("button", { name: "保存", exact: true });
  await save.click();
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    b("导出天下图").click(),
  ]);
  const data = readFileSync((await file.path())!);
  await page.keyboard.press("Escape");
  await b("会盟").click();
  await b("合兵共伐 · 240 金").last().click();
  await b("存档管理").click();
  await save.click();
  await b("确认覆盖").click();
  await expect(slot).toContainText("860");
  const input = page.getByLabel("导入天下图", { exact: true });
  const send = (buffer: Buffer) =>
    input.setInputFiles({
      name: "天下图.json",
      mimeType: "application/json",
      buffer,
    });
  await send(Buffer.from('{"version":1,"player":"wei"}'));
  await expect(page.getByRole("alert")).toContainText("无法读取");
  await expect(slot).toContainText("860");
  await send(data);
  await b("确认读取").click();
  await expect(page.locator(".treasury")).toContainText("1100");
  await b("存档管理").click();
  await expect(slot).toContainText("860");
  await page.screenshot({ path: "test-results/v36-archives.png" });
});

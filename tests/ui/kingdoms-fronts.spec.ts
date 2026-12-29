import { test, expect, type Page } from "@playwright/test";

const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const snap = (page: Page, id: string) =>
  page.screenshot({ path: "test-results/realm310-" + id + ".png" });
test("出兵前切换城邑预览真实战场，关闭不发兵", async ({ page: p }) => {
  const b = (s: string) => button(p, s);
  await p.goto("/");
  await b("战场训练营").click();
  await b("世界模式").click();
  await b("执掌蜀汉，开创新局").click();
  await b("魏 · 长安").click();
  await b("地形预览").click();
  const hashes = new Set<string>();
  for (const [name, key] of [
    ["长安", "wei"],
    ["剑阁", "shu"],
    ["建业", "wu"],
    ["敦煌", "desert"],
  ]) {
    await p.getByLabel("查阅城邑").selectOption(name);
    await expect(p.getByLabel(name + "攻守图")).toBeVisible();
    await expect(
      p
        .getByRole("dialog", { name: "城邑地形" })
        .getByRole("heading", { name, exact: true }),
    ).toBeVisible();
    const img = p.locator(".seat-preview canvas");
    hashes.add((await img.screenshot()).toString("base64"));
    await snap(p, key);
  }
  expect(hashes.size).toBe(4);
  await b("关闭地形图").click();
  await expect(b("出兵长安 · 200 金")).toBeVisible();
  await expect(p.locator(".treasury")).toContainText("1100");
});
test("从兵籍征募调防，军营限制超编与自由改兵龄，实战地图可见", async ({
  page: p,
}) => {
  const b = (s: string) => button(p, s);
  await p.goto("/");
  await b("战场训练营").click();
  await b("世界模式").click();
  await b("执掌蜀汉，开创新局").click();
  await b("兵籍").click();
  const roll = p.locator(".muster");
  await expect(roll).toContainText("102,000");
  await p.getByLabel("调防城邑").selectOption("汉中");
  await p.getByLabel("征调人数").fill("500");
  await b("征入本城 · 50 金").click();
  await expect(roll).toContainText("102,500");
  await b("编入机动军").click();
  await expect(roll).toContainText("36,500");
  await expect(p.locator(".treasury")).toContainText("1050");
  await snap(p, "roll");
  await p.setViewportSize({ width: 1120, height: 720 });
  await expect(b("调回本城")).toBeInViewport();
  await snap(p, "small");
  await b("调回本城").click();
  await expect(roll).toContainText("36,000");
  await p.setViewportSize({ width: 1440, height: 900 });
  await b("魏 · 长安").click();
  await b("出兵长安 · 200 金").click();
  await expect(p.getByLabel("玄甲军训练度")).not.toBeEditable();
  await expect(b("敌方军团")).toHaveCount(0);
  for (const label of [
    "铁浮屠人数",
    "敌方初始金钱",
    "敌方收入",
    "敌方国号",
    "粮车运量",
  ])
    await expect(p.getByLabel(label)).toHaveCount(0);
  await b("增加军团").click();
  await expect(p.locator(".setup-row")).toHaveCount(7);
  await b("恢复当前配置").click();
  await expect(p.locator(".setup-row")).toHaveCount(6);
  await p.getByLabel("玄甲军人数").fill("36000");
  await b("完成配置，进入部署").click();
  await expect(p.locator(".camp-hint")).toContainText("超过兵籍上限");
  await p.getByLabel("玄甲军人数").fill("5600");
  await expect(p.locator(".toast")).toHaveCount(0);
  await snap(p, "camp");
  await b("完成配置，进入部署").click();
  await b("开始战役").click();
  await b("暂停战役").click();
  await p.getByTitle("重置镜头").click();
  await p.mouse.move(6, 6);
  await snap(p, "changan");
});
test("守关部队实际抵达后登楼，暂停时仍显示驻守", async ({ page: p }) => {
  const b = (s: string) => button(p, s);
  await p.goto("/");
  await b("战场训练营").click();
  await b("读取存档").click();
  await p
    .locator('input[type="file"]')
    .setInputFiles("test-results/v310-gate.json");
  const canvas = p.locator(".battle-canvas canvas");
  await expect(canvas).toBeVisible();
  const box = (await canvas.boundingBox())!;
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await p.mouse.wheel(0, -1650);
  await b("继续战役").click();
  await expect(
    p.getByText("驻守 · 防御 → 汉中前关", { exact: false }).first(),
  ).toBeVisible({ timeout: 12000 });
  await b("暂停战役").click();
  await expect(p.getByText("关隘防御×1.65")).toBeVisible();
  await p.waitForTimeout(1550);
  await snap(p, "gate");
});
test("攻克长安先登楼再显示战果，结算后版图更新", async ({ page: p }) => {
  const b = (s: string) => button(p, s);
  await p.goto("/");
  await b("战场训练营").click();
  await b("读取存档").click();
  await p
    .locator('input[type="file"]')
    .setInputFiles("test-results/v310-city.json");
  const canvas = p.locator(".battle-canvas canvas");
  await expect(canvas).toBeVisible();
  const box = (await canvas.boundingBox())!;
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await p.mouse.wheel(0, -1650);
  await b("继续战役").click();
  await expect(
    p.getByText("驻守 · 防御 → 长安", { exact: false }).first(),
  ).toBeVisible();
  await expect(b("结算战果，返回天下图")).not.toBeVisible();
  await p.waitForTimeout(720);
  await snap(p, "siege");
  await b("结算战果，返回天下图").click();
  await expect(b("蜀 · 长安")).toBeVisible();
});

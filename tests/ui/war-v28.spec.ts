import { test, expect } from "@playwright/test";

test("战场选图、自绘多营多关、单军断粮及分营招募", async ({ page }) => {
  test.setTimeout(75000);
  const b = (name: string) => page.getByRole("button", { name, exact: true });
  const lobby = async () => {
    await page.goto("/");
    await b("战场训练营").click();
    await b("开始新训练").click();
  };
  await lobby();
  await expect(page.getByText(/淝水/).first()).toBeVisible();
  await page.screenshot({ path: "test-results/V2.8-maps.png" });
  await page.locator(".new-board").click();
  await page.getByLabel("地图名称").fill("两关夹道");
  const canvas = page.getByLabel("战场画布");
  const box = (await canvas.boundingBox())!;
  const draw = async (tool: string, x: number, y: number) => {
    await b(tool).click();
    await canvas.click({
      position: { x: (box.width * x) / 128, y: (box.height * y) / 128 },
    });
  };
  await page.getByLabel("选用底图").selectOption("linchuan");
  await draw("我方分营", 40, 78);
  await draw("敌方分营", 86, 73);
  await draw("关隘", 81, 45);
  await draw("关隘", 54, 83);
  await page.mouse.move(0, 0);
  await page.screenshot({ path: "test-results/V2.8-editor.png" });
  await b("保存地图").click();
  await expect(b("两关夹道")).toBeVisible();
  await lobby();
  await b("两关夹道").click();
  await b("完成配置，进入部署").click();
  await b("开始战役").click();
  await b("暂停战役").click();
  await b("规划粮道").click();
  await b("断粮").click();
  await expect(page.getByText(/已断粮停运/).first()).toBeVisible();
  const board = page.locator(".battle-canvas canvas");
  await board.click({ button: "right", position: { x: 120, y: 157 } });
  await expect(b("恢复供粮")).toBeVisible();
  await page.screenshot({ path: "test-results/V2.8-logistics.png" });
  await b("恢复供粮").click();
  await b("大本营").click();
  await page.getByLabel("招募营寨").selectOption("site-2");
  await expect(page.getByLabel("招募营寨")).toHaveValue("site-2");
});
test("攻营军令直接锁定城格，读档后守军与城防同屏", async ({ page }) => {
  const b = (name: string) => page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await b("战场训练营").click();
  await b("读取存档").click();
  await page
    .locator("input[type=file]")
    .setInputFiles(".superpowers/v27-ui/siege.json");
  await b("攻打敌营").click();
  await expect(page.getByText(/已锁定攻打/).first()).toBeVisible();
  await b("定位目标").click();
  await expect(page.locator(".battle-canvas canvas")).toBeVisible();
  await page.waitForTimeout(700);
  const board = page.locator(".battle-canvas canvas");
  const area = (await board.boundingBox())!;
  await page.mouse.move(area.x + area.width / 2, area.y + area.height / 2);
  await page.mouse.wheel(0, -350);
  await page.waitForTimeout(300);
  await page.screenshot({ path: "test-results/V2.8-siege.png" });
  await board.click({ button: "right" });
  await b("攻打东安城").click();
  await expect(page.getByText(/进攻 → 东安城/).first()).toBeVisible();
});

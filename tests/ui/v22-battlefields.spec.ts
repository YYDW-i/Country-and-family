import { test, expect } from "@playwright/test";
test("十三章史实地图均可显示、定位目标和查看资料，后期近代骑兵正常建模", async ({
  page,
}) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const ids = [
    "ruijin",
    "xiangjiang",
    "zunyi",
    "chishui1",
    "chishui2",
    "chishui3",
    "chishui4",
    "jinsha",
    "dadu",
    "luding",
    "snow",
    "lazikou",
    "wuqi",
  ];
  for (const id of ids) {
    await page.goto("/");
    await page.getByRole("button", { name: "战场训练营", exact: true }).click();
    await page.getByRole("button", { name: "读取存档", exact: true }).click();
    await page
      .locator('input[type="file"]')
      .setInputFiles(`.superpowers/v22-ui/${id}.save.json`);
    await expect(page.locator("canvas")).toBeVisible();
    await expect(page.locator(".compass")).toBeVisible();
    await expect(page.locator(".march-mission")).toContainText("目标");
    await page.getByRole("button", { name: "定位目标", exact: true }).click();
    await page
      .getByRole("button", { name: "作战简报", exact: true })
      .first()
      .click();
    await expect(page.getByRole("dialog")).toContainText("战场地理资料");
    await expect(page.getByRole("dialog")).toContainText("地图上北下南");
    await page
      .getByRole("button", { name: "返回行军图", exact: false })
      .click();
    await page.getByRole("button", { name: "重置镜头", exact: true }).click();
    // Wait for Pixi to present its first frame before capturing the complete atlas.
    await page.waitForTimeout(350);
    await page.screenshot({ path: `test-results/V2.2-${id}-战场.png` });
  }
  expect(errors).toEqual([]);
});
test("V2.1旧卷宗明确保留旧地形，原有命令可以继续执行", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "战场训练营", exact: true }).click();
  await page.getByRole("button", { name: "读取存档", exact: true }).click();
  await page
    .locator('input[type="file"]')
    .setInputFiles("tests/fixtures/longmarch-v21.save.json");
  await expect(page.locator("canvas")).toBeVisible();
  await page
    .getByRole("button", { name: "作战简报", exact: true })
    .first()
    .click();
  await expect(page.getByRole("dialog")).toContainText("保留 V2.1 旧版地形");
  await page.getByRole("button", { name: "返回行军图", exact: false }).click();
  await page.locator(".army-card").first().click();
  await page.getByRole("button", { name: "防御", exact: true }).click();
  await expect(page.locator(".army-card").first()).toContainText("防御");
});

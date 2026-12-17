import { test, expect } from "@playwright/test";
test("自绘战场持久保存，重新选择后发动战技和急行军", async ({ page }) => {
  test.setTimeout(60000);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const lobby = async () => {
    await page.goto("/");
    await button("战场训练营").click();
    await button("开始新训练").click();
  };
  await lobby();
  await page.screenshot({ path: "test-results/V2.7-maps.png" });
  await page.locator(".new-board").click();
  await page.getByLabel("地图名称").fill("雁回谷");
  await page.getByLabel("选用底图").selectOption("cangling");
  await button("河流").click();
  const canvas = page.getByLabel("战场画布");
  const b = (await canvas.boundingBox())!;
  await page.mouse.move(b.x + b.width * 0.08, b.y + b.height * 0.18);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.35, b.y + b.height * 0.6, {
    steps: 16,
  });
  await page.mouse.up();
  await button("撤销").click();
  await button("重做").click();
  await button("桥梁").click();
  await page.mouse.move(b.x + b.width * 0.2, b.y + b.height * 0.45);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.28, b.y + b.height * 0.4, {
    steps: 8,
  });
  await page.mouse.up();
  await page.mouse.move(0, 0);
  await page.screenshot({ path: "test-results/V2.7-editor.png" });
  await button("保存地图").click();
  await expect(button("雁回谷")).toBeVisible();
  await lobby();
  await button("雁回谷").click();
  await expect(page.locator(".training-camp")).toContainText("雁回谷");
  await button("完成配置，进入部署").click();
  await button("开始战役").click();
  await button("暂停战役").click();
  await button("方阵推进").click();
  await expect(button("方阵推进")).toBeDisabled();
  await button("急行军").click();
  const board = page.locator(".battle-canvas canvas");
  const box = (await board.boundingBox())!;
  await board.click({
    button: "right",
    position: { x: box.width * 0.32, y: box.height * 0.5 },
  });
  await button("急行军至此").click();
  await expect(page.locator(".army-order-readout")).toContainText("急行军");
  await page.locator(".army-card").filter({ hasText: "穿云营" }).click();
  await button("万箭齐发").click();
  await expect(button("万箭齐发")).toBeDisabled();
  await expect(page.locator(".toast")).toHaveCount(0, { timeout: 10000 });
  await page.screenshot({ path: "test-results/V2.7-field.png" });
});
test("攻城战果与交互复盘", async ({ page }) => {
  test.setTimeout(60000);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await button("战场训练营").click();
  await button("读取存档").click();
  await page
    .locator("input[type=file]")
    .setInputFiles(".superpowers/v27-ui/siege.json");
  await button("4×").click();
  await button("继续战役").click();
  await expect(page.getByRole("heading", { name: "山河告捷" })).toBeVisible({
    timeout: 15000,
  });
  await page.screenshot({ path: "test-results/V2.7-result.png" });
  await button("战役报告").click();
  await page
    .getByLabel("按军令跳转")
    .selectOption({
      label: await page
        .locator(".replay option")
        .filter({ hasText: "万箭齐发" })
        .innerText(),
    });
  await expect(page.locator(".decision")).toContainText("万箭齐发");
  await page.screenshot({ path: "test-results/V2.7-review.png" });
  await button("下一刻").click();
  await button("上一刻").click();
  await expect(page.locator(".decision")).toContainText("万箭齐发");
  await button("返回战果").click();
  await button("同图重新配置").click();
  await expect(page.getByRole("heading", { name: "战前军营" })).toBeVisible();
});

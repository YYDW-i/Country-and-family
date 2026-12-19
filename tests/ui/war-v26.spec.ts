import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import type { World } from "../../src/core/types";
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
test("开局设置粮价和天数，发车报价、在途装载、自动休整与手册一致", async ({
  page,
}) => {
  test.setTimeout(60000);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await button("战场训练营").click();
  await button("单机模式").click();
  await button("临川会战").click();
  const field = (name: string) => page.getByLabel(name, { exact: true });
  await expect(field("携粮上限")).toHaveValue("4");
  await expect(field("每车补给")).toHaveValue("0.5");
  await expect(field("粮价")).toHaveValue("10");
  await field("携粮上限").fill("5");
  await field("每车补给").fill("6");
  await expect(page.getByRole("alert")).toContainText("上限");
  await field("每车补给").fill("0.8");
  await field("粮价").fill("12");
  await field("玄甲军人数").fill("4000");
  await expect(page.locator(".rations-config")).toContainText("39 钱");
  await page.screenshot({ path: "test-results/V2.6-camp.png" });
  await button("完成配置，进入部署").click();
  await button("开始战役").click();
  await expect(page.locator(".army-order-readout")).toContainText("自动休整");
  await button("暂停战役").click();
  await expect(page.locator(".supply-dock")).toContainText("天");
  await button("发车 39").click();
  await expect(page.locator(".funds")).toContainText("961");
  await expect(page.locator(".supply-dock")).toContainText("在途");
  await page.locator(".mini-map button").click();
  await expect(page.locator(".toast")).toHaveCount(0, { timeout: 10000 });
  await page.screenshot({ path: "test-results/V2.6-field.png" });
  await button("大本营").click();
  await expect(page.locator(".hq-panel")).toContainText("3200 人日");
  await expect(page.locator(".hq-panel")).toContainText("每 8 小时");
  await expect(page.locator(".hq-panel")).toContainText("可供现员 0.8 天");
  await expect(page.locator(".toast")).toHaveCount(0, { timeout: 10000 });
  await page.screenshot({ path: "test-results/V2.6-hq.png" });
  await page.keyboard.press("Escape");
  await button("战争手册").click();
  await button("补给与休整").click();
  await expect(page.locator(".manual-content")).toContainText("体力为 0");
  await expect(page.locator(".manual-content")).toContainText("埋伏");
  await expect(page.locator(".war-manual>.eyebrow")).toContainText(
    "V" + version,
  );
  await field("搜索战争规则").fill("休整恢复");
  await page.getByText("休整恢复", { exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/V2.6-rest.png" });
  await field("搜索战争规则").fill("士气与追击");
  await expect(page.locator(".manual-content")).toContainText("最高 130");
  await page.keyboard.press("Escape");
  await button("存档管理").click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    button("导出存档文件").click(),
  ]);
  const w: World = JSON.parse(
    JSON.parse(readFileSync(await download.path(), "utf8")).payload,
  );
  expect(w.economy?.rations).toEqual({ capacity: 5, load: 0.8, price: 12 });
  expect(w.economy?.convoys[0].cargo).toBe(3200);
  expect(w.armies[0].food).toBeCloseTo(5 - w.tick / 1440, 7);
});

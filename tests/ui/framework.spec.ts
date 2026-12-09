import { expect, test, type Page } from "@playwright/test";
import { createFixture } from "./fixtures";

async function loadTraining(page: Page, phase = "battle") {
  const w = createFixture();
  w.phase = phase;
  await page.goto("/");
  await page.getByRole("button", { name: "战场训练营", exact: true }).click();
  await page.getByRole("button", { name: "读取存档", exact: true }).click();
  await page.locator('input[type="file"]').setInputFiles({ name: "V1.2旧档.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(w)) });
}
test("冷启动三模式同级、占位不产生战局或存档，训练可选已有三战", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "山河兵略", exact: true })).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
  for (const mode of ["历史模式", "自由模式"]) {
    await page.getByRole("button", { name: mode, exact: true }).click();
    await expect(page.getByRole("heading", { name: `${mode} · 待开发`, exact: true })).toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem("shanhe-save-slots-v1"))).toBeNull();
    await page.getByRole("button", { name: "返回主菜单", exact: true }).click();
  }
  await page.screenshot({ path: "test-results/V1.3-游戏主菜单.png", fullPage: true });
  await page.getByRole("button", { name: "战场训练营", exact: true }).click();
  await page.getByRole("button", { name: "开始新训练", exact: true }).click();
  for (const name of ["临川会战", "苍岭之役", "东安决战"]) await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
});
test("旧战役恢复，返回取消尊重运行状态，放弃返回后无残留画布并可重入", async ({ page }) => {
  await loadTraining(page);
  await expect(page.locator("canvas")).toHaveCount(1);
  await page.getByRole("button", { name: "继续战役", exact: true }).click();
  await page.getByRole("button", { name: "返回主菜单", exact: true }).click();
  await expect(page.getByRole("heading", { name: "返回游戏主菜单", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "取消返回", exact: true }).click();
  await expect(page.locator(".live-status")).toContainText("战局进行中");
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: "返回主菜单", exact: true }).click();
  await page.getByRole("button", { name: "取消返回", exact: true }).click();
  await expect(page.locator(".live-status")).toContainText("战局已暂停");
  for (let i = 0; i < 2; i++) {
    await page.getByRole("button", { name: "返回主菜单", exact: true }).click();
    await page.getByRole("button", { name: "不保存返回", exact: true }).click();
    await expect(page.locator("canvas")).toHaveCount(0);
    await loadTraining(page);
    await expect(page.locator("canvas")).toHaveCount(1);
  }
});
test("保存失败留在战局，选择空槽保存成功后返回，再读档恢复", async ({ page }) => {
  await loadTraining(page);
  await page.getByRole("button", { name: "返回主菜单", exact: true }).click();
  await page.getByRole("button", { name: "保存后返回", exact: true }).click();
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    (window as unknown as { restoreStorage: () => void }).restoreStorage = () => { Storage.prototype.setItem = original; };
    Storage.prototype.setItem = function (key, value) { if (key === "shanhe-save-slots-v1") throw new Error("磁盘空间不足"); original.call(this, key, value); };
  });
  await page.locator(".save-slots>div").first().getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("磁盘空间不足");
  await expect(page.locator("canvas")).toHaveCount(1);
  await page.evaluate(() => (window as unknown as { restoreStorage: () => void }).restoreStorage());
  await page.locator(".save-slots>div").first().getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.locator("canvas")).toHaveCount(0);
  await page.getByRole("button", { name: "战场训练营", exact: true }).click();
  await page.getByRole("button", { name: "读取存档", exact: true }).click();
  await expect(page.locator(".save-slots").getByRole("button", { name: "保存", exact: true })).toHaveCount(0);
  await page.locator(".save-slots>div").first().getByRole("button", { name: "读取", exact: true }).click();
  await expect(page.locator("canvas")).toHaveCount(1);
  await expect(page.locator(".live-status")).toContainText("战局已暂停");
});

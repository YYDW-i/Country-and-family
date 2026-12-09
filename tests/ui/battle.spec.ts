import { test, expect } from "@playwright/test";
test("地图、军团、暂停倍速与指南可以操作", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.getByRole("button", { name: "进入战场", exact: true }).click();
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.locator(".army-card")).toHaveCount(6);
  await page.locator(".army-card").nth(2).click();
  await expect(page.locator(".selected-banner h2")).toHaveText("穿云营");
  await page.getByRole("button", { name: "继续战役", exact: true }).click();
  await expect(page.locator(".live-status")).toContainText("战局进行中");
  await page.keyboard.press("Space");
  await expect(page.locator(".live-status")).toContainText("战局已暂停");
  await page.getByRole("button", { name: "行军指南" }).click();
  await expect(
    page.getByRole("heading", { name: "行军指南", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "返回战场" }).click();
  await page.screenshot({ path: "test-results/战场预览.png", fullPage: true });
  expect(errors).toEqual([]);
});

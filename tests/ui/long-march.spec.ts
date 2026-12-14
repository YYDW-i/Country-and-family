import { test, expect } from "@playwright/test";
test("真实行军完成护送后，战报可继承进入湘江而非跳回军营", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "战场训练营", exact: true }).click();
  await page.getByRole("button", { name: "读取存档", exact: true }).click();
  await page
    .locator('input[type="file"]')
    .setInputFiles(".superpowers/v21-ui/march-near.save.json");
  await page
    .locator(".army-card")
    .filter({ hasText: "军委第一野战纵队" })
    .click();
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("battle-camera", { detail: { x: 130, y: 273 } }),
    ),
  );
  await page.waitForTimeout(200);
  const box = (await page.locator("canvas").boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2 + 60, {
    button: "right",
  });
  await page.getByRole("button", { name: "4×", exact: true }).click();
  await page.getByRole("button", { name: "继续战役", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "山河告捷", exact: true }),
  ).toBeVisible({ timeout: 20000 });
  await page
    .getByRole("button", { name: "继承军团，下一战", exact: false })
    .click();
  await expect(page.locator(".campaign-heading")).toContainText("湘江战役");
  await expect(page.locator(".mini-map")).toContainText("384 × 384");
  await expect(page.locator(".setup-panel")).toHaveCount(0);
});
test("长征路线、分章演练、作战简报与384格存读", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.getByRole("button", { name: "战场训练营", exact: true }).click();
  await page.getByRole("button", { name: "开始新训练", exact: true }).click();
  await page
    .getByRole("button", { name: "红军长征 · 大地图历史战役", exact: true })
    .click();
  await expect(
    page.getByRole("img", { name: "中央红军长征路线示意图" }),
  ).toBeVisible();
  await expect(page.locator(".march-chapters button")).toHaveCount(13);
  await page.screenshot({
    path: "test-results/V2.1-长征路线.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "从瑞金启程", exact: true }).click();
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.locator(".mini-map")).toContainText("384 × 384");
  await expect(page.locator(".roster-title")).toContainText("中国工农红军");
  await expect(page.locator(".march-mission")).toContainText("贡江南岸转移区");
  await page
    .getByRole("button", { name: "作战简报", exact: true })
    .first()
    .click();
  await expect(page.getByRole("dialog")).toContainText("不是逐军团史实人数");
  await page.getByRole("button", { name: "返回行军图", exact: false }).click();
  await page.getByRole("button", { name: "存档管理", exact: true }).click();
  const slot = page.locator(".save-slots>div").first();
  await slot.getByRole("button", { name: "保存", exact: true }).click();
  for (let i = 1; i < 3; i++)
    await page
      .locator(".save-slots>div")
      .nth(i)
      .getByRole("button", { name: "保存", exact: true })
      .click();
  await slot.getByRole("button", { name: "读取", exact: true }).click();
  await expect(page.locator(".mini-map")).toContainText("384 × 384");
  await page
    .getByRole("application", { name: "战场缩略图，点击定位" })
    .click({ position: { x: 70, y: 60 } });
  await page.getByRole("button", { name: "重置镜头", exact: true }).click();
  await page.screenshot({
    path: "test-results/V2.1-长征大地图.png",
    fullPage: true,
  });
  expect(errors).toEqual([]);
});
test("原三个战役新开局默认256格，可切换128格", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "战场训练营", exact: true }).click();
  await page.getByRole("button", { name: "开始新训练", exact: true }).click();
  await expect(page.getByLabel("战场规模", { exact: true })).toHaveValue("256");
  await page.getByLabel("战场规模", { exact: true }).selectOption("128");
  await expect(page.getByLabel("战场规模", { exact: true })).toHaveValue("128");
  await page.getByLabel("战场规模", { exact: true }).selectOption("256");
  await page.getByRole("button", { name: "临川会战", exact: true }).click();
  await page
    .getByRole("button", { name: "完成配置，进入部署", exact: true })
    .click();
  await expect(page.locator(".mini-map")).toContainText("256 × 256");
});

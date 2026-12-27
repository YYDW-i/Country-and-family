import { expect, test } from "@playwright/test";
import { createFixture } from "./fixtures";

test("资源未就绪时显示启动动画，主菜单出现后让出操作", async ({ page }) => {
  let release!: () => void;
  const wait = new Promise<void>((resolve) => (release = resolve));
  await page.route(
    /\/(tests\/ui\/play\.tsx|assets\/index-[\w-]+\.js)(\?.*)?$/,
    async (route) => {
      await wait;
      await route.continue();
    },
  );
  await page.goto("/", { waitUntil: "commit" });
  const progress = page.getByRole("progressbar");
  try {
    await expect(progress).toBeVisible();
    expect(
      await progress.evaluate((e) => e.getAnimations({ subtree: true }).length),
    ).toBeGreaterThan(0);
  } finally {
    release();
  }
  await expect(page.getByRole("heading", { name: "山河兵略" })).toBeVisible();
  await expect(progress).toHaveCount(0);
});

test("行军中点进攻立即替换军令，战场卷宗可预览、取消覆盖并删除", async ({
  page,
}) => {
  const b = (name: string) => page.getByRole("button", { name, exact: true });
  await page.setViewportSize({ width: 1120, height: 720 });
  await page.goto("/");
  await b("战场训练营").click();
  await b("读取存档").click();
  const w = createFixture();
  w.armies[1].position = { x: 39, y: 60 };
  await page.locator("input[type=file]").setInputFiles({
    name: "临川.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(w)),
  });
  await b("行军").click();
  const canvas = page.locator(".battle-canvas canvas");
  const box = (await canvas.boundingBox())!;
  await canvas.click({
    button: "right",
    position: { x: box.width * 0.3, y: box.height * 0.5 },
  });
  const current = page.locator(".army-order-readout");
  await expect(current).toContainText("停火");
  await b("进攻").click();
  await expect(current).toContainText("进攻 → 铁浮屠");
  await expect(current).not.toContainText("停火");
  await b("存档管理").click();
  const slot = page.locator(".save-slots>div").first();
  await slot.getByRole("button", { name: "保存" }).click();
  await expect(slot).toContainText("临川会战");
  await expect(slot).toContainText("2,000");
  await expect(slot).toContainText("06:00");
  await slot.getByRole("button", { name: "保存" }).click();
  await b("取消").click();
  await expect(slot).toContainText("临川会战");
  await page.reload();
  await b("战场训练营").click();
  await b("读取存档").click();
  await expect(slot).toContainText("2,000");
  await page.screenshot({ path: "test-results/V3.4-战役卷宗.png" });
  await slot.getByRole("button", { name: "删除" }).click();
  await b("确认删除").click();
  await expect(slot).toContainText("空白卷宗");
  await expect(slot.getByRole("button", { name: "读取" })).toHaveCount(0);
});

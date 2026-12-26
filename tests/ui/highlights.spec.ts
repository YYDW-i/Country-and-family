import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createFixture } from "./fixtures";

async function load(page: Page, world: ReturnType<typeof createFixture>) {
  await page.goto("/");
  await page.getByRole("button", { name: "战场训练营", exact: true }).click();
  await page.getByRole("button", { name: "读取存档", exact: true }).click();
  await page.locator("input[type=file]").setInputFiles({
    name: "临川会战.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(world)),
  });
}

test("实战剪辑可选片、暂停、拖动、重播和导出 WebM", async ({ page }, info) => {
  test.setTimeout(60000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const w = createFixture();
  const [a, b] = w.armies;
  a.name = "穿云营";
  a.cohorts[0].troopType = "archers";
  a.position = { x: 96, y: 60 };
  b.position = { x: 105, y: 60 };
  b.initialStrength = b.cohorts[0].count = 50;
  b.morale = 9;
  w.map.facilities[3].capture = 82;
  await load(page, w);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("4×").click();
  await button("继续战役").click();
  await expect(page.locator(".battle-totals")).toContainText("0 ∶ 1", {
    timeout: 15000,
  });
  await button("战役报告").click();
  const canvas = page.getByLabel("战役高光画面");
  const frame = () =>
    canvas.evaluate((el) => (el as HTMLCanvasElement).toDataURL());
  const progress = page.getByLabel("高光进度");
  const start = await frame();
  await button("播放高光").click();
  await expect
    .poll(async () => Number(await progress.inputValue()))
    .toBeGreaterThan(300);
  await button("暂停高光").click();
  const paused = await progress.inputValue();
  expect((await frame()) !== start).toBe(true);
  await page.waitForTimeout(200);
  expect(await progress.inputValue()).toBe(paused);
  await progress.press("End");
  await button("重播高光").click();
  await expect(button("暂停高光")).toBeVisible();
  await page.getByRole("button", { name: /夺取据点/ }).click();
  await button("暂停高光").click();
  await progress.press("Home");
  await progress.press("PageUp");
  await page.screenshot({ path: info.outputPath("highlights.png") });
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 18000 }),
    button("导出视频").click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.webm$/);
  const data = readFileSync((await download.path())!);
  expect(data.subarray(0, 4).toString("hex")).toBe("1a45dfa3");
  expect(data.length).toBeGreaterThan(10000);
  await expect(button("定位战况曲线")).toBeVisible();
  await button("定位战况曲线").click();
  await expect(page.locator(".odds-chart")).toBeInViewport();
  await expect(page.locator(".decision")).toContainText("07:38");
  await button("返回战果").click();
  await expect(canvas).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("旧档仅有终局数据时不伪造战况或高光", async ({ page }) => {
  const w = createFixture();
  w.phase = "report";
  w.result = { winner: "sheng", reason: "守住阵地", tick: 0 };
  await load(page, w);
  await expect(page.locator(".battle-totals")).toContainText("双方无损");
  await page.getByRole("button", { name: "战役报告", exact: true }).click();
  await expect(page.getByLabel("战役高光画面")).toHaveCount(0);
  await expect(page.locator(".replay")).toContainText("仅展示终局数据");
});

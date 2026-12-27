import { expect, test, type Page } from "@playwright/test";
import { createFixture } from "./fixtures";

async function load(page: Page, distance = 13, wall = false) {
  const w = createFixture();
  w.map.cells.fill("plain");
  const a = w.armies[0];
  a.position = { x: 32, y: 60 };
  const b = structuredClone(a);
  b.id = "s1";
  b.name = "友军第二团";
  b.position.x += distance;
  b.cohorts.forEach((c, i) => (c.id = `other-${i}`));
  w.armies.splice(1, 0, b);
  w.armies[2].position = { x: 110, y: 90 };
  if (wall) for (let y = 0; y < 128; y++) w.map.cells[y * 128 + 38] = "river";
  await page.goto("/");
  await page.getByRole("button", { name: "战场训练营", exact: true }).click();
  await page.getByRole("button", { name: "读取存档", exact: true }).click();
  await page.locator('input[type="file"]').setInputFiles({
    name: "合并入口演练.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(w)),
  });
  await page.locator(".army-card").first().click();
}

test("六格内同兵种默认沿用主军番号，小窗口无需滚动即可合军", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1120, height: 720 });
  await load(page, 6);
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  await btn("合并军团").click();
  await page.getByLabel("合并对象", { exact: true }).selectOption("s1");
  const confirm = btn("确认合并");
  await expect(confirm).toBeEnabled({ timeout: 2000 });
  await expect(confirm).toBeInViewport({ ratio: 1 });
  const name = page.getByLabel("合并后番号", { exact: true });
  await expect(name).toHaveValue("玄甲军");
  await page.screenshot({ path: "test-results/v36-merge.png" });
  await name.fill("  ");
  await confirm.click();
  await expect(page.locator(".army-card")).toHaveCount(1);
  await expect(page.locator(".army-card.selected")).toContainText("玄甲军");
  await expect(page.locator(".army-card.selected")).toContainText("4,000");
});

test("单选即可选择合并对象，远距有会合入口，到位后可命名合并", async ({
  page,
}) => {
  await load(page);
  await expect(
    page.getByRole("button", { name: "合并军团", exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "合并军团", exact: true }).click();
  await page.getByLabel("合并对象", { exact: true }).selectOption("s1");
  await expect(page.getByRole("dialog")).toContainText("13.0格");
  await expect(
    page.getByRole("button", { name: "确认合并", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "下令会合", exact: true }).click();
  await expect(page.locator(".live-status")).toContainText("战局已暂停");
  await page.getByRole("button", { name: "4×", exact: true }).click();
  await page.getByRole("button", { name: "继续战役", exact: true }).click();
  await expect(
    page.locator(".army-card").filter({ hasText: "友军第二团" }),
  ).toContainText("休整", { timeout: 15000 });
  await page.getByRole("button", { name: "合并军团", exact: true }).click();
  await page.getByLabel("合并后番号", { exact: true }).fill("会合完成合军");
  await expect(
    page.getByRole("button", { name: "确认合并", exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "确认合并", exact: true }).click();
  await expect(page.locator(".army-card")).toHaveCount(1);
  await expect(page.locator(".army-card")).toContainText("会合完成合军");
  await expect(page.locator(".army-card")).toContainText("4,000");
});

test("不可达时说明原因，不能借会合越过无渡口的河道", async ({ page }) => {
  await load(page, 13, true);
  await page.getByRole("button", { name: "合并军团", exact: true }).click();
  await page.getByLabel("合并对象", { exact: true }).selectOption("s1");
  await expect(page.getByRole("dialog")).toContainText("没有可达的会合位置");
  await expect(
    page.getByRole("button", { name: "下令会合", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "取消合并", exact: true }).click();
  await expect(page.locator(".army-card")).toHaveCount(2);
});

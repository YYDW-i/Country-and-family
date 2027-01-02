import { test, expect, type Page } from "@playwright/test";
import { battleFixture, fullFixture, loadFull } from "./full-fixtures";
test.use({ viewport: { width: 1366, height: 768 } });
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function click(p: Page, ...names: string[]) {
  for (const name of names) await button(p, name).click();
}
async function show(p: Page, name: string) {
  await p.mouse.move(0, 0);
  await p.locator(".career-toast").first().waitFor({ state: "hidden" });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({
    path: "test-results/v319/" + name + ".jpg",
    animations: "disabled",
    quality: 92,
  });
}
test("巡抚收支按省汇总，五档税率预估与账本相符", async ({ page: p }) => {
  await loadFull(p, battleFixture("province-board"));
  await click(p, "户", "收支表");
  const box = p.locator(".fiscal-desk");
  await expect(box).toContainText("全省");
  await expect(box.locator("tbody tr")).toHaveCount(4);
  await expect(box).toContainText("160 / 120 / 80");
  await expect(box).toContainText("军费");
  await expect(box).toContainText("纳入府库");
  await show(p, "budget");
  await click(p, "人口");
  const vals = (
    await box.locator("tbody tr td:nth-child(2)").allTextContents()
  ).map((t) => +t.replaceAll(",", ""));
  expect(vals).toEqual([...vals].sort((a, b) => a - b));
  await click(p, "合卷", "户", "税率调整");
  await expect(p.locator(".tax-options button")).toHaveCount(5);
  await show(p, "tax");
  const heavy = button(p, "重税 40%");
  const expected = await heavy.locator("span").nth(1).textContent();
  await heavy.click();
  await expect(heavy).toHaveAttribute("aria-pressed", "true");
  await click(p, "查看收支表");
  await expect(box.locator(".fiscal-metrics strong").nth(1)).toHaveText(
    expected!,
  );
});
test("福建任上四县可查，双省督署八县可查", async ({ page: p }) => {
  for (const [rank, count] of [
    [13, 4],
    [15, 8],
  ]) {
    const s = fullFixture(rank);
    if (rank === 13) {
      const g = s.expansion!.government;
      g.activeCountyId = g.locationId = "yongan";
      g.officeLocationId = "yongan";
      s.treasury.county = g.counties.yongan.treasury;
      s.county = g.counties.yongan.indicators;
    }
    await loadFull(p, s);
    await click(p, "衙门");
    await p.locator(".face-row button").first().click();
    await click(p, "升堂理事", "户", "收支表");
    const d = p.locator(".fiscal-desk");
    await expect(d).toContainText("福建");
    await expect(d.locator("tbody tr")).toHaveCount(count);
    await p.setViewportSize({ width: 1024, height: 640 });
    await expect(d).toBeVisible();
    expect(
      await d.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
  }
});
test("治所开拔即让位，已行军灰显，点驻军合编选帅", async ({ page: p }) => {
  await loadFull(p, battleFixture("province-board"));
  await click(p, "兵", "组建军团");
  const nav = (s: string) =>
    p.locator(".expedition nav").getByText(s, { exact: true }).click();
  await expect(p.locator(".exp-command")).toContainText("治所已有");
  await nav("调兵遣将");
  await click(p, "行动");
  await p.locator(".exp-town").nth(1).click();
  await p.getByRole("button", { name: /移师.+下月到达/ }).click();
  const used = p.locator(".exp-army[data-moved=true]");
  await expect(used).toHaveCount(1);
  await expect(used).toHaveCSS("filter", "grayscale(1)");
  await expect(button(p, "行动")).toBeDisabled();
  await nav("组建军团");
  await p.getByLabel("集团军名").fill("怀远军");
  await click(p, "出兵");
  await expect(p.locator(".exp-army")).toHaveCount(2);
  await click(p, "行动");
  await used.click();
  const merge = p.locator(".exp-merge");
  await expect(merge).toContainText("选择主帅");
  await show(p, "merge");
  await merge.locator("button").filter({ hasText: "振武军" }).click();
  await expect(p.locator(".exp-army")).toHaveCount(1);
  await expect(used).toHaveCount(1);
  await expect(p.locator(".exp-command")).toContainText("2200 人");
  await expect(button(p, "行动")).toBeDisabled();
});

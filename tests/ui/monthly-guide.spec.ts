import { schedule, restUntilDawn, readReport } from "./full-fixtures";
import { test, expect, type Page } from "@playwright/test";
import playCivil from "../../scripts/play-civil.cjs";
import { battleFixture, fullFixture, loadFull } from "./full-fixtures";

async function capture(page: Page, id: string) {
  await page.locator(".career-toast").waitFor({ state: "hidden" });
  await page
    .locator("img")
    .evaluateAll((nodes: HTMLImageElement[]) =>
      Promise.all(nodes.map((n) => n.decode())),
    );
  await expect(
    page
      .locator(".career-window-body,.monthly-strip,.academy")
      .evaluateAll((nodes) =>
        nodes.every((n) => n.scrollWidth <= n.clientWidth + 2),
      ),
  ).resolves.toBe(true);
  await page.screenshot({
    path: "test-results/v39/" + id + ".jpg",
    quality: 91,
    animations: "disabled",
  });
}

test("从县试到升迁指引、相逢与次月回音", async ({ page }) => {
  test.setTimeout(170000);
  await page.setViewportSize({ width: 1366, height: 768 });
  const click = (name: string | RegExp) =>
    page.getByRole("button", { name, exact: typeof name === "string" }).click();
  const escape = () => page.keyboard.press("Escape");
  await page.goto("/");
  await click("自由模式");
  await playCivil(page, async (i) => {
    if (i === 0) await capture(page, "academy");
  });
  await expect(page.getByTestId("career-ap")).toContainText("清晨");
  await expect(
    page.getByRole("button", { name: "军务", exact: true }),
  ).toHaveCount(0);
  await click("本月指引");
  const guide = page.locator("#monthly-guide");
  await expect(guide).toContainText("任期");
  await expect(guide).toContainText("季度任用");
  await capture(page, "guide");
  await escape();
  await expect(guide).toBeHidden();
  await click("衙门");
  await page.locator(".face-card").first().click();
  await click("升堂理事");
  await click("奏疏");
  await capture(page, "office");
  await escape();
  await expect(page.locator(".callers button").first()).toBeVisible();
  await click("退");
  await click("自宅");
  await click("家书与亲属");
  await capture(page, "encounter");
  const encounter = (await page.locator(".ink-encounter h3").innerText())
    .split("·")
    .at(-1)!
    .trim();
  await click("前往相逢");
  await click("听下去");
  await click(/信任 \+8/);
  await expect(page.getByRole("combobox").last().locator("option")).toHaveCount(
    2,
  );
  await expect(page.getByRole("combobox").last()).toContainText(encounter);
  await expect(page.getByTestId("career-ap")).toContainText("黄昏");
  await escape();
  await restUntilDawn(page);
  await click("启程");
  await loadFull(page, schedule(battleFixture("month-two"), "tasks"));
  await click("衙门");
  await page.locator(".face-row button").first().click();
  await click("升堂理事");
  await readReport(page, "tasks");
  await capture(page, "petition");
  await click(/先运沙袋/);
  await expect(page.getByRole("dialog")).toContainText("河工 +3");
  await escape();
  await expect(page.locator(".callers button")).toHaveCount(0);
  await click("退");
  await restUntilDawn(page);
  await click("启程");
  await click("本月指引");
  await expect(guide).toContainText("北滩堵住了决口");
  await capture(page, "echo");
  await escape();
  await page.keyboard.press("Control+s");
  await capture(page, "archive");
});

test("文官交接后军营、钱粮和见闻按任书显示", async ({ page }) => {
  await page.setViewportSize({ width: 1120, height: 760 });
  await loadFull(page, fullFixture());
  await page.getByRole("button", { name: "任用", exact: true }).click();
  await page.getByText("另择仕途 · 转任军职").click();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: /交接后转任军需/ }).click();
  await expect(
    page.getByRole("button", { name: "军营", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "公署", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "本月指引" }).click();
  const guide = page.locator("#monthly-guide");
  await expect(guide).toContainText("本月军务");
  await expect(guide).not.toContainText("账册差异");
  await expect(guide).not.toContainText("本月政务");
  await capture(page, "camp");
});
test("领军将领从指引直达军团整备，切到存档仍可落卷", async ({ page }) => {
  const state = battleFixture("camp-new");
  await loadFull(page, state);
  await page.getByRole("button", { name: "本月指引" }).click();
  await expect(page.locator("#monthly-guide")).toContainText("胜战达标");
  await capture(page, "command");
  await page
    .locator("#monthly-guide")
    .getByRole("button", { name: /整备军团与出征/ })
    .click();
  await expect(page.getByRole("tab", { name: "军团整备" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.keyboard.press("Control+s");
  await page
    .getByRole("button", { name: "保存到手动槽1", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("已保存");
});

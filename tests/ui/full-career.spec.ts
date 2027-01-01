import { readReport, schedule } from "./full-fixtures";
import { expect, test } from "@playwright/test";
import {
  battleFixture,
  docketFixture,
  fullFixture,
  gameFixture,
  loadFull,
} from "./full-fixtures";

test("首月公署是急件分流和证物听证，均有实际不同操作", async ({ page }) => {
  await loadFull(page, schedule(fullFixture(), "priority", "evidence"));
  await page.getByRole("button", { name: "衙门", exact: true }).click();
  await page.locator(".face-card").first().click();
  await page.getByRole("button", { name: "升堂理事" }).click();
  await readReport(page, "government");
  await expect(page.getByRole("dialog")).toContainText("来文急缓与签批分流");
  await page.getByLabel("拨款责任分流").selectOption("superior");
  await page
    .getByRole("button", { name: "签署处置 · 清晨同办", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("已");
  await page.keyboard.press("Escape");
  await readReport(page, "government");
  await page.getByLabel("印鉴底簿").check();
  await page.getByLabel("里正方守正证言").check();
  await page.getByLabel("处置意见").selectOption("rehear");
  await page
    .getByRole("button", { name: "签署处置 · 清晨同办", exact: true })
    .click();
  await expect(page.getByTestId("career-ap")).toContainText("清晨");
  await expect(page.getByRole("dialog")).toContainText("结案");
});

test("家庭场景、人物寻访、事件小游戏和保存入口均可操作", async ({ page }) => {
  await loadFull(page, fullFixture());
  await page.getByRole("button", { name: "自宅", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "自宅", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: /家书与亲属/ }).click();
  await expect(page.getByRole("dialog")).toContainText("一家灯火");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "回城", exact: true }).click();
  await page.getByRole("button", { name: "衙门", exact: true }).click();
  await page.locator(".face-card").first().click();
  await page.getByRole("button", { name: "升堂理事" }).click();
  await page.locator(".callers button").first().click();
  await page.getByRole("button", { name: "细问原委" }).click();
  await page
    .getByRole("button", { name: /可选：账册配对/ })
    .first()
    .click();
  await expect(page.getByRole("dialog")).toContainText("账册配对");
  await page.getByRole("checkbox").first().check();
  await page.keyboard.press("Control+s");
  await page
    .getByRole("button", { name: "保存到手动槽1", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("已保存");
  await page.reload();
  await page.getByRole("button", { name: "自由模式", exact: true }).click();
  await page.getByRole("button", { name: "读取生涯卷宗", exact: true }).click();
  await page.getByRole("button", { name: "读取手动槽1", exact: true }).click();
  await expect(page.getByRole("checkbox").first()).toBeChecked();
});

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1366, height: 768 },
]) {
  test(`各类政务窗口可达 ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    test.setTimeout(120000);
    await page.setViewportSize(viewport);
    for (const kind of [
      "priority",
      "evidence",
      "patrol",
      "engineering",
      "grain",
      "evaluation",
      "policy",
      "coordination",
      "council",
    ] as const) {
      await loadFull(page, docketFixture(kind));
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.screenshot({
        path: `test-results/V2-${viewport.width}-${kind}.png`,
      });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
  });
  test(
    "六项见闻游戏可达 " + viewport.width + "x" + viewport.height,
    async ({ page }) => {
      await page.setViewportSize(viewport);
      for (const kind of [
        "ledger",
        "water",
        "warehouse",
        "documents",
        "lantern",
        "pairs",
      ] as const) {
        await loadFull(page, gameFixture(kind));
        await expect(page.getByRole("dialog")).toBeVisible();
        if (kind === "water")
          await expect(
            page.getByRole("button", { name: /水路第/ }),
          ).toHaveCount(20);
        if (kind === "warehouse")
          await expect(
            page.getByRole("button", { name: /仓位\d/ }),
          ).toHaveCount(20);
        await page.screenshot({
          path: `test-results/V2-${viewport.width}-${kind}.png`,
        });
      }
    },
  );
  test(
    "家庭军营与终章窗口可达 " + viewport.width + "x" + viewport.height,
    async ({ page }) => {
      await page.setViewportSize(viewport);
      for (const panel of [
        "family",
        "events",
        "military",
        "ending",
        "appointments",
      ] as const) {
        const s = fullFixture();
        s.ui.panel = panel;
        await loadFull(page, s);
        await expect(page.getByRole("dialog")).toBeVisible();
        await page.screenshot({
          path: `test-results/V2-${viewport.width}-${panel}.png`,
        });
      }
      for (const scene of [
        "office",
        "town",
        "river",
        "people",
        "home",
      ] as const) {
        const s = fullFixture();
        s.ui.scene = scene;
        await loadFull(page, s);
        await page.locator(".career-stage").evaluate(async (el) => {
          const img = new Image();
          img.src = getComputedStyle(el).backgroundImage.slice(5, -2);
          await img.decode();
          await Promise.all(
            [...el.querySelectorAll("img")].map((img) => img.decode()),
          );
        });
        if (scene === "home")
          await expect(page.locator(".residence")).toBeVisible();
        else if (scene === "people")
          await expect(
            page.getByRole("button", { name: "人物", exact: true }),
          ).toHaveCount(0);
        await expect(page.locator(".career-stage")).toBeVisible();
        await page.screenshot({
          path: `test-results/V2-${viewport.width}-${scene}.png`,
        });
      }
    },
  );
}

test("自由战役部署和开战断点都可保存，读取不会退回战前", async ({ page }) => {
  await loadFull(page, battleFixture());
  await expect(page.locator(".war-desk .roster")).toBeVisible();
  await expect(page.locator(".war-desk canvas")).toHaveCount(1);
  await expect(page.locator(".war-desk .reorg-actions")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "军营", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "查看军令" }).click();
  await expect(page.getByRole("dialog")).toContainText("死守苍梧隘");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "开始战役", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "暂停战役", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "暂停战役", exact: true }).click();
  await page.keyboard.press("Control+s");
  await page
    .getByRole("button", { name: "保存到手动槽1", exact: true })
    .click();
  await expect(page.locator(".career-toast")).toContainText("已保存");
  await page.reload();
  await page.getByRole("button", { name: "自由模式", exact: true }).click();
  await page.getByRole("button", { name: "读取生涯卷宗", exact: true }).click();
  await page.getByRole("button", { name: "读取手动槽1", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "继续战役", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "开始战役", exact: true }),
  ).toHaveCount(0);
  await page.screenshot({ path: "test-results/V2-军役断点.png" });
});
test("自由军令从战报断点结算返回军营，不进入训练营", async ({ page }) => {
  await loadFull(page, battleFixture("report"));
  await expect(page.getByRole("dialog")).toContainText("军团战绩");
  await page.getByRole("button", { name: "结算并返回军营" }).click();
  await expect(page.locator(".career-game")).toBeVisible();
  await expect(page.locator(".war-desk")).toHaveCount(0);
  await expect(page.locator(".career-toast")).toContainText("战后损益");
});

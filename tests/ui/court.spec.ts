import { schedule, loadFull, fullFixture } from "./full-fixtures";
import { expect, test } from "@playwright/test";

for (const viewport of [
  { width: 1366, height: 768 },
  { width: 1080, height: 680 },
]) {
  test("从堂上接见到听讼、游艺与事件 " + viewport.width, async ({ page }) => {
    test.setTimeout(180000);
    await page.setViewportSize(viewport);
    const click = (name: string | RegExp) =>
      page
        .getByRole("button", { name, exact: typeof name === "string" })
        .click();
    const shot = async (name: string) => {
      await page.locator(".career-toast").waitFor({ state: "hidden" });
      await page.screenshot({
        path: "test-results/V24-" + viewport.width + "-" + name + ".png",
      });
      const overflow = await page
        .locator(".career-window-body")
        .evaluateAll((nodes) =>
          nodes.some((n) => n.scrollWidth > n.clientWidth + 2),
        );
      expect(overflow).toBe(false);
    };
    await page.goto("/");
    await click("自由模式");
    await expect(page.locator(".atlas-land")).toBeVisible();
    await shot("创建");
    await loadFull(page, schedule(fullFixture(5), "hearing"));
    await click("衙门");
    await page.locator(".face-card").first().click();
    await click("升堂理事");
    await shot("县署");
    await expect(page.getByTestId("career-ap")).toContainText("清晨");
    await click("奏疏");
    await shot("公署");
    await click("合卷");
    await click("击鼓鸣冤");
    await click("直接阅卷");
    await click(/询问船娘/);
    await click(/采信 · 船尾竹牌/);
    await click(/询问栈丁/);
    await click(/采信 · 留栈簿/);
    await click(/留栈待修/);
    await shot("听讼");
    await click("呈交案卷 · 清晨同办");
    await expect(page.getByRole("dialog")).toContainText("据实采纳");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("career-ap")).toContainText("清晨");
    await click("奏");
    await expect(page.locator(".seal-menu")).not.toContainText(
      /幕僚代办|堂审案卷|考绩回报/,
    );
    await click("取消");
    await expect(page.getByTestId("career-ap")).toContainText("清晨");
    await click("退");
    await click(/灯棚缺了一角/);
    await click("细问原委");
    await click(/九宫点灯/);
    const lamp = page.locator(".festival-board button").first();
    const before = await lamp.getAttribute("aria-pressed");
    await lamp.click();
    await expect(lamp).toHaveAttribute(
      "aria-pressed",
      before === "true" ? "false" : "true",
    );
    await expect(lamp).not.toHaveCSS("background-image", "none");
    await shot("点灯");
    await click("回到对话");
    await expect(page.getByRole("dialog")).toContainText("灯棚缺了一角");
    await shot("见闻");
    await page.keyboard.press("Escape");
    await click(/印坊里的小徒弟/);
    await click("细问原委");
    await click(/印花寻双/);
    await page.locator(".festival-board button").nth(1).click();
    await shot("寻双");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("career-ap")).toContainText("晌午");
  });
}

import { test, expect } from "@playwright/test";
import { loadFull } from "./full-fixtures";
import { battleFixture } from "./full-fixtures";
test.use({ viewport: { width: 1366, height: 768 } });
for (const action of ["关闭面板", "结算并继续月末", "战场内实战"])
  test("省军大捷，" + action + "应自动交接并回治所", async ({ page: p }) => {
    const s = battleFixture(
      action === "战场内实战" ? "province-live" : "province-report",
    );
    p.on("pageerror", (e) => console.error(e.message));
    await loadFull(p, s);
    if (action === "战场内实战") {
      await p.getByRole("button", { name: "4×", exact: true }).click();
      await p.keyboard.press("Space");
    }
    const report = p.getByRole("button", {
      name: "结算并继续月末",
      exact: true,
    });
    await expect(report).toBeVisible({ timeout: 40000 });
    await (
      action === "关闭面板"
        ? p.getByRole("button", { name: action, exact: true })
        : report
    ).click();

    await expect(p.locator(".war-desk")).toHaveCount(0);
    await expect(
      p.getByRole("button", { name: "启程", exact: true }),
    ).toBeVisible();
    await p
      .getByRole("dialog", { name: "月结回顾" })
      .getByRole("button", { name: "启程", exact: true })
      .click();
    await expect(
      p.getByRole("button", { name: "衙门", exact: true }),
    ).toBeVisible();
    await expect(p.getByTestId("career-ap")).toContainText("清晨");
  });
test("同月第二道军令进入新战场，第一役战报不得重复停留", async ({
  page: p,
}) => {
  await loadFull(p, battleFixture("province-second"));
  await p.getByRole("button", { name: "结算并继续月末" }).click();
  await expect(p.getByRole("button", { name: "结算并继续月末" })).toHaveCount(
    0,
  );
  await expect(p.locator(".war-desk")).toContainText("援军");
});

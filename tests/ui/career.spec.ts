import { test, expect } from "@playwright/test";
import { loadFull, fullFixture } from "./full-fixtures";
import playCivil from "../../scripts/play-civil.cjs";

async function sceneReady(page: import("@playwright/test").Page) {
  await page.locator(".career-stage").evaluate(async (node) => {
    const url = getComputedStyle(node).backgroundImage.slice(5, -2);
    const background = new Image();
    background.src = url;
    await background.decode();
    await Promise.all(
      [...node.querySelectorAll("img")].map((img) => img.decode()),
    );
  });
  const skip = page.getByRole("button", { name: "跳过文字", exact: true });
  if (await skip.isVisible()) await skip.click();
}

async function openOffice(page: import("@playwright/test").Page) {
  await page.getByRole("button", { name: "衙门", exact: true }).click();
  await page.locator(".face-row button").first().click();
  await page.getByRole("button", { name: "升堂理事", exact: true }).click();
  await expect(
    page.getByRole("navigation", { name: "衙署各司" }),
  ).toBeVisible();
}
async function begin(page: import("@playwright/test").Page, create = false) {
  if (create) {
    test.setTimeout(180000);
    await page.goto("/");
    await page.getByRole("button", { name: "自由模式", exact: true }).click();
    await page.getByLabel("姓名", { exact: true }).fill("沈知行");
    await playCivil(page);
  } else await loadFull(page, fullFixture());
  await openOffice(page);
}
test("创建角色、核对真实账册、月结和手动卷宗恢复", async ({ page }) => {
  await begin(page, true);
  await expect(page.getByTestId("career-ap")).toContainText("清晨");
  await page.getByRole("button", { name: "核验账册", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("原始凭证");
  const recorded = Number(
    await page.getByTestId("ledger-recorded").textContent(),
  );
  const received = Number(
    await page.getByTestId("ledger-received").textContent(),
  );
  await page.getByLabel("核实差额").fill(String(recorded - received));
  await page.getByRole("button", { name: "提交核验", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("核验");
  await expect(page.getByTestId("career-ap")).toContainText("清晨");
  await page.getByRole("button", { name: "关闭工作窗", exact: true }).click();
  await page.getByRole("button", { name: "月末结算", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("俸禄");
  await page
    .getByRole("button", { name: "确认并进入下月", exact: true })
    .click();
  await page.getByRole("button", { name: "启程" }).click();
  await expect(page.getByTestId("career-date")).toContainText("五月");
  await page.keyboard.press("Control+s");
  await page.getByLabel("卷宗名称").fill("五月案牍");
  await page
    .getByRole("button", { name: "保存到手动槽1", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("已保存");
  await page.reload();
  await page.getByRole("button", { name: "自由模式", exact: true }).click();
  await page.getByRole("button", { name: "读取生涯卷宗", exact: true }).click();
  await page.getByRole("button", { name: "读取手动槽1", exact: true }).click();
  await expect(page.getByTestId("career-date")).toContainText("五月");
  await expect(page.getByTestId("career-ap")).toContainText("清晨");
});

test("核验草稿断点恢复、跨模式坏档拒绝且训练目录不变", async ({ page }) => {
  await begin(page);
  await page.evaluate(() =>
    localStorage.setItem("shanhe-save-slots-v1", "训练卷宗隔离哨兵"),
  );
  await page.getByRole("button", { name: "核验账册", exact: true }).click();
  await page.getByLabel("核实差额").fill("12");
  await page.keyboard.press("Control+s");
  await page
    .getByRole("button", { name: "保存到手动槽1", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("已保存");
  const before = await page.evaluate(() =>
    localStorage.getItem("shanhe-free-career-v1:manual-1"),
  );
  await page.getByLabel("导入自由模式存档").setInputFiles({
    name: "训练营存档.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({ mode: "training", format: "shanhe-save" }),
    ),
  });
  await expect(page.getByRole("status")).toContainText("无法读取");
  expect(
    await page.evaluate(() =>
      localStorage.getItem("shanhe-free-career-v1:manual-1"),
    ),
  ).toBe(before);
  expect(
    await page.evaluate(() => localStorage.getItem("shanhe-save-slots-v1")),
  ).toBe("训练卷宗隔离哨兵");
  await page.reload();
  await page.getByRole("button", { name: "自由模式", exact: true }).click();
  await page.getByRole("button", { name: "读取生涯卷宗", exact: true }).click();
  await page.getByRole("button", { name: "读取手动槽1", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveAccessibleName("案牍核验");
  await expect(page.getByLabel("核实差额")).toHaveValue("12");
});

test("保存写入失败不误报，书办越权签批被拒绝，工作窗焦点可达", async ({
  page,
}) => {
  await loadFull(page, fullFixture(0));
  await openOffice(page);
  await page.getByRole("button", { name: "户", exact: true }).click();
  await page.getByRole("button", { name: "治理预算" }).click();
  await expect(page.getByRole("dialog")).toContainText("无预算签批权限");
  await expect(
    page.getByRole("button", { name: "登记本月预算", exact: true }),
  ).toBeDisabled();
  await page.keyboard.press("Tab");
  expect(
    await page
      .getByRole("dialog")
      .evaluate((el) => el.contains(document.activeElement)),
  ).toBe(true);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+s");
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k.startsWith("shanhe-free-career-v1:"))
        throw new Error("模拟存储已满");
      return set.call(this, k, v);
    };
  });
  await page
    .getByRole("button", { name: "保存到手动槽1", exact: true })
    .click();
  await expect(page.locator(".career-toast")).toContainText("保存卷宗失败");
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("长数字草稿仍可保存，卷宗改名在关闭重开后保留", async ({ page }) => {
  await begin(page);
  await page.getByRole("button", { name: "核验账册", exact: true }).click();
  await page.getByLabel("核实差额").fill("1".repeat(101));
  await page.keyboard.press("Control+s");
  await page.getByLabel("卷宗名称").fill("保留改名");
  await page
    .getByRole("button", { name: "保存到手动槽1", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("已保存");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+s");
  await expect(page.getByLabel("卷宗名称")).toHaveValue("保留改名");
});

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1366, height: 768 },
]) {
  test(`三场景和关键工作窗无溢出 ${viewport.width}×${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await loadFull(page, fullFixture());
    const label = `${viewport.width}x${viewport.height}`;
    await sceneReady(page);
    await page.screenshot({ path: `test-results/F0.2-${label}-县城.png` });
    await page.getByRole("button", { name: "街市", exact: true }).click();
    await page.locator(".face-card").filter({ hasText: "萧何" }).click();
    await page.getByRole("button", { name: "查看", exact: true }).click();
    await expect(
      page
        .getByRole("dialog")
        .getByRole("heading", { name: "萧何", exact: true }),
    ).toBeVisible();
    await page.screenshot({ path: "test-results/F0.2-" + label + "-会面.png" });
    await page.getByRole("button", { name: "返回", exact: true }).click();
    await page.getByRole("button", { name: "回城", exact: true }).click();
    await openOffice(page);
    await sceneReady(page);
    await page.screenshot({ path: "test-results/F0.2-" + label + "-县署.png" });
    await page.getByRole("button", { name: "核验账册", exact: true }).click();
    await page.screenshot({ path: `test-results/F0.2-${label}-账册.png` });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const dialog = await page.getByRole("dialog").boundingBox();
    expect(dialog!.y).toBeGreaterThanOrEqual(0);
    expect(dialog!.y + dialog!.height).toBeLessThanOrEqual(viewport.height);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toContainText("生涯菜单");
  });
}

test("从军抉择、鏖战与战中存读点", async ({ page }) => {
  await page.goto("/");
  const button = (name: string | RegExp) =>
    page.getByRole("button", { name, exact: typeof name === "string" });
  await button("自由模式").click();
  await button(/从军/).click();
  await button("投身行伍").click();
  await button("军营").click();
  await button("议事帐").click();
  await expect(button("披甲出战")).toHaveCount(0);
  await button(/接过老兵的角弓/).click();
  await button(/常规 · 边军/).click();
  await button("披甲出战").click();
  await expect(page.locator(".wilds")).toContainText("鏖战");
  await expect(button(/引弓/)).toContainText("×10");
  await page.keyboard.down("d");
  await page.keyboard.down("l");
  await expect(button(/引弓/)).not.toContainText("×10");
  await page.keyboard.up("l");
  await page.keyboard.up("d");
  await page.keyboard.press("Control+s");
  await page.getByLabel("卷宗名称").fill("雪前试射");
  await button("保存到手动槽1").click();
  await expect(page.getByRole("dialog")).toContainText("雪前一烽 · 阵中");
  await page.reload();
  await button("自由模式").click();
  await button("读取生涯卷宗").click();
  await button("读取手动槽1").click();
  await expect(page.locator(".wilds")).toContainText("鏖战");
  await expect(button(/引弓/)).not.toContainText("×10");
  await page.keyboard.press("Escape");
  await expect(button("继续启程")).toBeVisible();
});
test("三联凭证能自动落数，取消勾选可重算", async ({ page }) => {
  await begin(page);
  await page.getByRole("button", { name: "核验账册", exact: true }).click();
  const cards = page.locator(".receipts button"),
    answer = page.getByLabel("核实差额");
  const diff =
    Number(await page.getByTestId("ledger-recorded").textContent()) -
    Number(await page.getByTestId("ledger-received").textContent());
  for (let i = 0; i < 3; i++) await cards.nth(i).click();
  await expect(answer).toHaveValue(String(diff));
  await cards.first().click();
  await expect(answer).toHaveValue("");
  await page.getByRole("button", { name: "一键勾稽" }).click();
  await expect(answer).toHaveValue(String(diff));
});

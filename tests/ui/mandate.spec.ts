import { expect, test, type Page } from "@playwright/test";
import { fullFixture, loadFull, battleFixture } from "./full-fixtures";
const press = async (p: Page, ...names: string[]) => {
  for (const name of names)
    await p.getByRole("button", { name, exact: true }).click();
};
async function office(p: Page) {
  await press(p, "衙门");
  await p.locator(".face-row button").first().click();
  await press(p, "升堂理事");
  await expect(p.locator(".office-purse")).toBeVisible();
}
async function shot(p: Page, name: string) {
  await p.mouse.move(1, 1);
  await p
    .locator(".career-toast,.mode-passage")
    .first()
    .waitFor({ state: "hidden" });
  await p.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [
        ...document.querySelectorAll<HTMLImageElement>(
          ".callers img,.party-roster img",
        ),
      ].map((i) => i.decode()),
    );
    await Promise.all(
      [
        ...document.querySelectorAll(
          ".report-landscape,.edict-view,.film-art,.party-tiles button",
        ),
      ].map(async (el) => {
        const src =
          getComputedStyle(el).backgroundImage.match(/url\("([^"]+)"\)/)?.[1];
        if (src) {
          const i = new Image();
          i.src = src;
          await i.decode();
        }
      }),
    );
    for (const a of document.getAnimations())
      if (Number.isFinite(a.effect?.getComputedTiming().endTime)) a.finish();
  });
  const bad = await p
    .locator(
      ".council,.desk-body,.career-window-body,.party-roster,.party-book,.rank-steps,.commission article",
    )
    .evaluateAll((els) =>
      els
        .filter(
          (el) =>
            el.scrollWidth > el.clientWidth + 3 ||
            el.getBoundingClientRect().right > innerWidth + 2,
        )
        .map((el) => el.className),
    );
  expect(bad).toEqual([]);
  await p.screenshot({
    path: "test-results/v316/" + name + ".jpg",
    animations: "disabled",
    quality: 92,
  });
}
test.use({ viewport: { width: 1366, height: 768 } });
test.beforeEach(() => test.setTimeout(65000));
test("长奏疏列表不挤字、实支与衙门余额同步", async ({ page: p }) => {
  const s = fullFixture(5),
    g = s.expansion!.government;
  g.bureau = {
    staff: [],
    districts: {},
    ledger: Array.from({ length: 16 }, (_, i) => ({
      month: 1,
      office: "magistrate",
      account: "county" as const,
      action:
        [
          "户籍清核",
          "秋粮入库",
          "请拨赈银",
          "堤坝岁修",
          "城西义仓移交帐册与清点回报",
        ][i] ?? "第" + i + "里秋收回执",
      cost: 0,
      grant: 0,
    })),
  };
  await loadFull(p, s);
  await office(p);
  await shot(p, "office");
  await press(p, "奏疏");
  const rows = p.locator(".reports nav button");
  for (const [width, height] of [
    [1366, 768],
    [1120, 760],
    [1080, 680],
  ]) {
    await p.setViewportSize({ width, height });
    expect(await rows.count()).toBeGreaterThan(10);
    const dims = await rows.evaluateAll((els) =>
      els.map((el) => [
        el.getBoundingClientRect().y,
        el.getBoundingClientRect().bottom,
        el.scrollHeight,
        el.clientHeight,
      ]),
    );
    expect(
      dims.every(([y, , a, b], i) => a <= b + 1 && (!i || dims[i - 1][1] <= y)),
    ).toBe(true);
    await rows.filter({ hasText: "城西义仓" }).click();
    await expect(p.locator(".report-landscape")).toContainText(
      "城西义仓移交帐册与清点回报",
    );
    await rows.filter({ hasText: "乡学近况" }).click();
    await expect(p.locator(".report-landscape")).toContainText("乡学近况");
    await rows.filter({ hasText: "河堤巡查" }).click();
    if (width === 1366) await shot(p, "memorial");
  }
  await press(p, "合卷", "礼");
  await expect(p.locator(".seal-menu")).not.toContainText("学田经费");
  await press(p, "延师兴学", "兴学教化", "合卷");
  await expect(p.locator(".office-purse")).toContainText(
    (s.treasury.county - 20).toLocaleString(),
  );
  await press(p, "户", "收支表");
  await shot(p, "silver");
});
test("核对门槛、接任知州并施政两县", async ({ page: p }) => {
  await loadFull(p, fullFixture(5));
  await press(p, "任用");
  await expect(p.locator(".rank-steps")).toContainText("政务能力");
  await shot(p, "rank");
  await loadFull(p, battleFixture("ready-for-zhou"));
  await press(p, "任用", "接受任命");
  await expect(p.locator(".commission h1")).toContainText("知州");
  await shot(p, "commission");
  await press(p, "收下");
  await p.keyboard.press("Escape");
  await office(p);
  await press(p, "户", "辖地治理");
  await expect(p.locator(".desk-body tbody tr")).toHaveCount(2);
  await p.getByRole("button", { name: "兴修" }).last().click();
  await shot(p, "districts");
});
test("巡抚训练运兵、创立派系、任命入社与议政", async ({ page: p }) => {
  await loadFull(p, fullFixture(13));
  await office(p);
  await press(p, "兵", "前线军需", "调仓百石", "训练五十 · 15 两", "押运前线");
  await expect(p.locator(".edict-answer")).toContainText("前线收讫");
  await shot(p, "supply");
  await press(p, "合卷", "局势", "派系");
  await p.getByLabel("社名").fill("澄江社");
  await press(p, "创建派系");
  await expect(p.locator(".party-news")).toContainText("开社");
  await p.keyboard.press("Escape");
  await press(p, "吏", "推荐人才", "确认举荐", "确认招募", "属员任免");
  await p
    .locator(".staff-list tbody tr")
    .first()
    .getByRole("button", { name: "调换" })
    .click();
  const name = await p.locator(".staff-list tbody td").first().innerText();
  await press(p, "上任", "合卷", "局势", "派系");
  await p.locator(".party-tiles button").last().click();
  await p.getByLabel("搜寻百官").fill(name);
  await expect(p.locator(".official-cards")).toContainText(name);
  await press(p, "官职");
  await p
    .locator(".official-cards button")
    .filter({ hasText: "拜访" })
    .first()
    .click();
  await expect(p.locator(".court-book")).toContainText("拜访");
  await press(p, "派系");
  await p
    .locator(".court-situation > article")
    .first()
    .evaluate((el) => (el.scrollTop = 0));
  await shot(p, "parties");
  await press(p, "提议兴农 · 15");
  await expect(p.locator(".party-news")).toContainText("廷议");
});
test("总督两省、尚书择部与宰相御前奏对", async ({ page: p }) => {
  await loadFull(p, fullFixture(15));
  await office(p);
  await press(p, "户", "辖地治理");
  await expect(p.locator(".desk-body tbody tr")).toHaveCount(8);
  await loadFull(p, fullFixture(16));
  await office(p);
  await press(p, "奏", "中枢施政");
  await shot(p, "ministry");
  await press(p, "领工部印", "颁行工部令");
  await expect(p.locator(".edict-answer")).toContainText("全国");
  const s = fullFixture(17);
  s.expansion!.government.mandate!.nextReport = 1;
  await loadFull(p, s);
  await office(p);
  await press(p, "本季御前奏对", "入殿面圣");
  await expect(p.locator(".edict-answer")).toContainText("御览");
  await shot(p, "throne");
});

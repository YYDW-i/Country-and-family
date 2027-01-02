import { expect, test, type Page } from "@playwright/test";
import { battleFixture, fullFixture, loadFull } from "./full-fixtures";

test.use({ viewport: { width: 1366, height: 768 } });
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function click(p: Page, ...names: string[]) {
  for (const name of names) await button(p, name).click();
}
async function shot(p: Page, name: string) {
  await p.mouse.move(0, 0);
  await p
    .locator(".career-toast,.mode-passage")
    .first()
    .waitFor({ state: "hidden" });
  await p.evaluate(async () => {
    await document.fonts.ready;
    const images = [...document.images];
    for (const el of document.querySelectorAll(
      ".candidate-row .local-portrait",
    )) {
      const url =
        getComputedStyle(el).backgroundImage.match(/url\("([^"]+)"\)/)?.[1];
      if (!url) continue;
      const img = new Image();
      img.src = url;
      images.push(img);
    }
    await Promise.all(images.map((img) => img.decode()));
  });
  await p.screenshot({
    path: "test-results/v319/" + name + ".jpg",
    animations: "disabled",
    quality: 92,
  });
  const overflow = await p.locator(".desk-body").evaluate((el) => ({
    width: el.scrollWidth - el.clientWidth,
    height: el.scrollHeight - el.clientHeight,
  }));
  expect(overflow.width).toBeLessThanOrEqual(2);
  expect(overflow.height).toBeLessThanOrEqual(2);
}

test("横排五选一，重开荐册不换人，名臣红字与官职对应属性蓝字", async ({
  page: p,
}) => {
  const s = fullFixture(5);
  s.seed = 19;
  s.expansion!.government.bureau = {
    ledger: [],
    districts: {},
    staff: [1, 7, 17, 21].map((i) => ({
      id: "person-" + i,
      job: "",
      martial: i % 3 > 0,
    })),
  };
  await loadFull(p, s);
  await click(p, "衙门");
  await p.locator(".face-row button").first().click();
  await click(p, "升堂理事", "吏");
  await expect(button(p, "请调武官")).toHaveCount(0);
  await click(p, "推荐人才", "确认举荐");
  const sheet = p.getByRole("dialog", { name: "本月荐册" });
  const cards = sheet.locator(".candidate-row button");
  await expect(cards).toHaveCount(5);
  await expect(
    sheet.locator(".candidate-row :is(img,.local-portrait)"),
  ).toHaveCount(5);
  const names = await cards.allTextContents();
  expect(new Set(names).size).toBe(5);
  expect(
    await cards.evaluateAll(
      (els) =>
        new Set(els.map((e) => Math.round(e.getBoundingClientRect().top))).size,
    ),
  ).toBe(1);
  await click(p, "暂不招募", "确认举荐");
  expect(await cards.allTextContents()).toEqual(names);
  await cards.last().click();
  const detail = sheet.getByLabel("人选属性");
  await expect(detail).toContainText(names.at(-1)!);
  await click(p, "诸葛亮");
  await expect(detail.locator("dd")).toHaveText(["96", "97", "88", "78", "96"]);
  await expect(detail).toContainText("综理政务");
  await expect(sheet.locator(".candidate-label .historical-name")).toHaveCSS(
    "color",
    "rgb(176, 22, 22)",
  );
  await shot(p, "recommend");
  await click(p, "确认招募");
  await expect(p.locator(".staff-list .historical-name")).toHaveText("诸葛亮");
  await expect(p.locator(".council footer .historical-name")).toHaveText(
    "诸葛亮",
  );
  await click(p, "属员任免");
  const post = p.locator("tr").filter({ hasText: "主簿" });
  await post.getByRole("button", { name: "调换" }).click();
  const table = p.locator(".staff-list");
  await expect(table.locator("tbody tr")).toHaveCount(5);
  await expect(table.locator("th.job-ability")).toHaveText("政务");
  await expect(table.locator("th.job-ability button")).toHaveCSS(
    "color",
    "rgb(17, 78, 156)",
  );
  await expect(table.locator("td.job-ability").first()).toHaveCSS(
    "font-weight",
    "800",
  );
  await click(p, "政务", "政务");
  await expect(table.locator("tbody tr").first()).toContainText("诸葛亮");
  await shot(p, "staff");
  await table
    .locator("tr")
    .filter({ hasText: "诸葛亮" })
    .getByRole("button", { name: "上任" })
    .click();
  await expect(post.locator(".historical-name")).toHaveText("诸葛亮");
  await click(p, "合卷", "吏", "推荐人才");
  await expect(button(p, "本月已办")).toBeDisabled();
});

test("军营通过同一荐册招募并任监军", async ({ page: p }) => {
  await p.setViewportSize({ width: 1080, height: 680 });
  await loadFull(p, battleFixture("camp-new"));
  await click(p, "军营");
  await p.locator(".face-card").first().click();
  await click(p, "入帐议事", "吏");
  await expect(button(p, "请调武官")).toHaveCount(0);
  await click(p, "推荐人才", "确认举荐");
  await expect(p.locator(".candidate-row button")).toHaveCount(5);
  const card = p.locator(".candidate-row button").last();
  const name = await card.getAttribute("aria-label");
  await card.click();
  await click(p, "确认招募", "属员任免");
  const post = p.locator("tr").filter({ hasText: "监军" });
  await post.getByRole("button", { name: "调换" }).click();
  await expect(p.locator("th.job-ability")).toHaveText("统率");
  await click(p, "上任");
  await expect(post).toContainText(name!);
});

import { expect, test, type Locator, type Page } from "@playwright/test";
import { RANKS } from "../../src/career/catalog";
import {
  battleFixture,
  docketFixture,
  fullFixture,
  gameFixture,
  loadFull,
} from "./full-fixtures";

async function press(p: Page, ...names: string[]) {
  for (const name of names)
    await p.getByRole("button", { name, exact: true }).click();
}

async function shot(p: Page, name: string) {
  await p.mouse.move(1, 1);
  await p.locator(".career-toast").first().waitFor({ state: "hidden" });
  await p.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images].map((x) => x.decode().catch(() => {})),
    );
  });
  await p.screenshot({
    path: "test-results/v319/" + name + ".jpg",
    quality: 92,
    animations: "disabled",
  });
}

// 取真实 CSS 色阶。深色蒙层按后方全白、浅色纸面按后方全黑计算对比度下限。
async function legible(surface: Locator, selector: string, light = false) {
  await expect(surface.locator(selector).first()).toBeVisible();
  const result = await surface.evaluate(
    (el, { selector, light }) => {
      const rgb = (v: string) => v.match(/[\d.]+/g)!.map(Number);
      const luma = ([r, g, b]: number[]) =>
        [r, g, b].reduce((sum, c, i) => {
          const v = c / 255;
          return (
            sum +
            [0.2126, 0.7152, 0.0722][i] *
              (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
          );
        }, 0);
      const stops =
        getComputedStyle(el).backgroundImage.match(/rgba?\([^)]+\)/g) ?? [];
      const backgrounds = stops.map((stop) => {
        const [r, g, b, a = 1] = rgb(stop);
        return luma([r, g, b].map((c) => a * c + (1 - a) * (light ? 0 : 255)));
      });
      const failures = [...el.querySelectorAll(selector)].filter((x) => {
        const color = luma(rgb(getComputedStyle(x).color));
        return backgrounds.some(
          (bg) =>
            (Math.max(bg, color) + 0.05) / (Math.min(bg, color) + 0.05) < 4.5,
        );
      });
      return {
        stops: stops.length,
        failures: failures.map((x) => x.textContent),
      };
    },
    { selector, light },
  );
  expect(result.stops).toBeGreaterThan(0);
  expect(result.failures).toEqual([]);
}

test("听讼堂全屏开场、采信、拟判和结案均可读", async ({ page }) => {
  const state = docketFixture("policy");
  state.ui.panel = "hearing";
  await page.setViewportSize({ width: 1920, height: 1080 });
  await loadFull(page, state);
  await legible(page.locator(".official-story article > div"), "small,p", true);
  await press(page, "直接阅卷");
  const room = page.locator(".hearing-room");
  for (const i of [0, 1]) {
    const action = room.locator(".witness-row article button").nth(i);
    await action.click();
    await action.click();
    await expect(action).toHaveAttribute("aria-pressed", "true");
  }
  await room.locator(".findings button").nth(1).click();
  for (const [width, height] of [
    [1920, 1080],
    [1366, 768],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(page.getByRole("dialog")).toHaveCSS("width", width + "px");
    const body = page.locator(".career-window-body");
    await legible(
      body,
      ".hearing-room > header :is(h3,p), .hearing-room h4, .hearing-room h4 small, .hearing-room footer span",
    );
    expect(await body.evaluate((x) => x.scrollWidth <= x.clientWidth + 1)).toBe(
      true,
    );
    if (width === 1920) await shot(page, "hearing");
  }
  await room.locator("footer button").click();
  await legible(room.locator(".case-ruling"), "strong,small");
});

test("全屏政务、请托、见闻和账册游戏沿用各自的文字底色", async ({ page }) => {
  const task = fullFixture(5);
  task.ui.panel = "tasks";
  task.ui.draft.taskId = task.tasks[0].id;
  const evidence = fullFixture();
  evidence.ui.panel = "government";
  evidence.ui.draft.taskId = evidence.expansion!.government.dockets.find(
    (d) => d.kind === "evidence",
  )!.id;
  for (const state of [task, evidence]) {
    await loadFull(page, state);
    await legible(
      page.locator(".official-story article > div"),
      "small,p",
      true,
    );
    await press(page, "直接阅卷");
    await expect(page.locator(".career-window-body")).toHaveCSS(
      "color",
      "rgb(246, 235, 213)",
    );
    await expect(page.locator(".career-window-body .audience")).toBeVisible();
    if (state.ui.panel === "government") await shot(page, "government");
  }
  const event = fullFixture();
  event.ui.panel = "events";
  event.ui.draft.taskId = event.expansion!.life.events[0].id;
  await loadFull(page, event);
  await press(page, "细问原委");
  await legible(page.locator(".event-scene article"), "small,p", true);
  await shot(page, "event");
  await loadFull(page, gameFixture("ledger"));
  await legible(
    page.locator(".career-window-body"),
    ".career-page-intro h3,.career-page-intro p,fieldset > p",
  );
  const table = page.getByRole("table");
  const row = table.locator("tbody tr").first();
  const item = await row.locator("td").nth(1).innerText();
  await row.getByRole("checkbox").check();
  await table.getByRole("button", { name: "原簿" }).click();
  const values = await table.locator("tbody td:nth-child(3)").allTextContents();
  expect(values.map(Number)).toEqual(values.map(Number).sort((a, b) => a - b));
  await expect(
    table.locator("tr").filter({ hasText: item }).getByRole("checkbox"),
  ).toBeChecked();
  await shot(page, "ledger-game");
});

test("官职表按品级、年资、能力排序，空缺在末尾，关闭即复原", async ({
  page,
}) => {
  const s = battleFixture("ready-for-zhou");
  const b = s.expansion!.government.bureau!;
  b.staff = ["县丞", "主簿", "教谕", ""].map((job, i) => ({
    job,
    id: s.people[i].id,
    martial: false,
  }));
  b.appointed = { "person-0": 1, "person-1": 3, "person-2": 11 };
  await loadFull(page, s);
  await press(page, "衙门");
  await page.locator(".face-row button").first().click();
  await press(page, "升堂理事", "吏", "官职表");
  const table = page.locator(".staff-list");
  await expect(table).toBeVisible();
  const original = await table.locator("tbody tr").allTextContents();
  const header = (name: string) =>
    table.getByRole("columnheader", { name, exact: true });
  const tenure = header("年资").getByRole("button");
  await tenure.focus();
  await page.keyboard.press("Enter");
  await expect(header("年资")).toHaveAttribute("aria-sort", "ascending");
  const months = table.locator("tbody td:nth-child(11)");
  expect((await months.allTextContents()).slice(0, 4)).toEqual([
    "2 月",
    "10 月",
    "1 年 0 月",
    "—",
  ]);
  await page.keyboard.press("Space");
  await expect(header("年资")).toHaveAttribute("aria-sort", "descending");
  expect((await months.allTextContents()).slice(0, 4)).toEqual([
    "1 年 0 月",
    "10 月",
    "2 月",
    "—",
  ]);
  await header("品级").click();
  const ranks = (
    await table.locator("tbody td:nth-child(9)").allTextContents()
  ).map((name) => RANKS.findIndex((r) => r.name === name));
  expect(ranks.at(-1)).toBe(-1);
  expect(ranks.slice(0, -1)).toEqual(ranks.slice(0, -1).sort((a, b) => a - b));
  await header("年岁").click();
  await shot(page, "sorted-staff");
  await page.getByLabel("搜索属员").fill(s.people[1].name);
  await expect(table.locator("tbody tr")).toHaveCount(1);
  await press(page, "合卷", "吏", "官职表");
  await expect(header("年岁")).toHaveAttribute("aria-sort", "none");
  expect(await table.locator("tbody tr").allTextContents()).toEqual(original);
});

test("历月账本按金额比较千分位、万两与负支出", async ({ page }) => {
  const s = docketFixture("council");
  s.ui.panel = "ledger";
  const entries = [121000, 2000, 8, 99999];
  s.monthlyLedger.forEach((row, i) => {
    row.publicReceived = row.publicPaid = entries[i];
    row.nationalExpense = row.countyExpense = 0;
  });
  await loadFull(page, s);
  const table = page.getByRole("table");
  await table.getByRole("button", { name: "额外入库" }).click();
  const cells = table.locator("tbody td:nth-child(5)");
  const expected = ["+8", "+2,000", "+99,999", "+12.1万"];
  await expect(cells).toHaveText(expected);
  await table.getByRole("button", { name: "额外入库" }).click();
  await expect(cells).toHaveText([...expected].reverse());
  await table.getByRole("button", { name: "公款实支" }).click();
  await expect(cells).toHaveText([...expected].reverse());
  await table.getByRole("button", { name: "月份" }).click();
  await expect(cells).toHaveText(["+12.1万", "+2,000", "+8", "+99,999"]);
});

test("百官、派系卡片依照当前筛选排序，重新打开恢复默认", async ({ page }) => {
  const s = fullFixture(13);
  s.ui.panel = "court";
  await loadFull(page, s);
  await press(page, "官职");
  const offices = page.locator(".official-cards article");
  const original = await offices.allTextContents();
  expect(original.length).toBeGreaterThan(1);
  await press(page, "按品级排序");
  const ranks = (
    await offices.locator("small:first-child").allTextContents()
  ).map((label) => RANKS.findIndex((r) => label.includes(r.name)));
  expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  await shot(page, "sorted-court");
  await press(page, "派系", "按权势排序");
  const powers = async () =>
    (await page.locator(".party-tiles button > div").allTextContents()).map(
      (label) => Number(label.match(/\d+/)![0]),
    );
  const values = await powers();
  expect(values).toEqual([...values].sort((a, b) => a - b));
  await press(page, "按权势排序");
  expect(await powers()).toEqual([...values].reverse());
  await press(page, "官职");
  expect(await offices.allTextContents()).toEqual(original);
});

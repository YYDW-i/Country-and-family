import { test, expect, type Page } from "@playwright/test";
import {
  restUntilDawn,
  loadFull,
  fullFixture,
  battleFixture,
} from "./full-fixtures";
const btn = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function snap(p: Page, name: string) {
  await p
    .locator(".mode-passage,.career-toast")
    .first()
    .waitFor({ state: "hidden" });
  await p.mouse.move(1, 1);
  await p.evaluate(async () => {
    const images = [...document.images];
    for (const el of document.querySelectorAll(
      ".seasonscape,.public-works,.scene-dialogue,.career-stage,.local-portrait,.court-art,.film-art,.exam-stage,.event-scene",
    )) {
      for (const [, src] of getComputedStyle(el).backgroundImage.matchAll(
        /url\("([^"]+)"\)/g,
      )) {
        const img = new Image();
        img.src = src;
        images.push(img);
      }
    }
    await Promise.all(images.map((im) => im.decode()));
    await document.fonts.ready;
    for (const a of document.getAnimations())
      if (Number.isFinite(a.effect?.getComputedTiming().endTime)) a.finish();
  });
  await p.screenshot({
    path: "test-results/v315/" + name + ".jpg",
    animations: "disabled",
    quality: 90,
  });
  const overflow = await p
    .locator(
      ".exam-stage,.exam-stage article,.scene-dialogue,.council,.street-stories,.month-scroll,.desk-body,.districts,.relative-detail,.character-sheet,.scene-head,.career-film article",
    )
    .evaluateAll((els) =>
      els
        .filter(
          (x) =>
            x.scrollWidth > x.clientWidth + 3 ||
            x.getBoundingClientRect().right > innerWidth + 2 ||
            x.getBoundingClientRect().bottom > innerHeight + 2,
        )
        .map((x) => x.className),
    );
  expect(overflow).toEqual([]);
}
test.beforeEach(() => test.setTimeout(60000));
test.use({ viewport: { width: 1366, height: 768 } });
test("县令升堂任免、户工联动、退堂存读和月结", async ({ page: p }) => {
  const s = fullFixture(5);
  s.player.gender = "male";
  await loadFull(p, s);
  const click = (n: string) => btn(p, n).click();
  await expect(btn(p, "人物")).toHaveCount(0);
  for (const name of ["事件", "游艺阁", "月末结算", "换一批"])
    await expect(btn(p, name)).toHaveCount(0);
  await expect(p.locator(".street-stories")).not.toContainText(
    /后方的旧册|账册差异/,
  );
  await snap(p, "town");
  await click("衙门");
  await expect(p.locator(".face-row")).toContainText("县丞");
  await snap(p, "gate");
  await p.locator(".face-row .face-card").first().click();
  await click("升堂理事");
  await snap(p, "office");
  const visitors = p.locator(".callers .story-pin");
  const count = await visitors.count();
  expect([1, 2, 3, 4]).toContain(count);
  await visitors.first().click();
  await expect(p.locator(".encounter-sheet")).toContainText("账册差异");
  await click("细问原委");
  await p
    .locator(".event-choice")
    .first()
    .getByRole("button", { name: "采用此案" })
    .click();
  await p.keyboard.press("Escape");
  await expect(visitors).toHaveCount(count - 1);
  await expect(p.getByTestId("career-ap")).toContainText("清晨");
  await expect(p.locator(".districts")).toHaveCount(0);
  await click("奏疏");
  await snap(p, "memorial");
  await click("合卷");
  await click("奏");
  await click("上奏");
  await snap(p, "petition");
  await click("合卷");
  await expect(btn(p, "兵")).toHaveCount(0);
  await click("吏");
  await snap(p, "seal");
  await click("推荐人才");
  await click("确认举荐");
  await click("确认招募");
  await click("属员任免");
  await click("任职说明");
  await click("返回名册");
  await p
    .locator(".staff-list tr")
    .filter({ hasText: "县丞" })
    .getByRole("button", { name: "调换" })
    .click();
  await click("上任");
  await snap(p, "staff");
  await click("合卷");
  await click("工");
  await click("招募工匠");
  await p.getByLabel("工匠人数").fill("4");
  await expect(p.locator(".council")).toContainText("30 两");
  await snap(p, "crafts");
  await click("确认招募");
  await click("合卷");
  await click("工");
  await click("安排建造");
  await snap(p, "works");
  await click("确认建造");
  await click("合卷");
  await click("户");
  await click("收支表");
  await expect(p.locator(".desk-body")).toContainText("农业");
  await snap(p, "economy");
  await click("合卷");
  await click("户");
  await click("历月账本");
  await expect(p.getByRole("dialog")).toContainText("本月实付公款 100 两");
  await expect(p.getByRole("dialog")).not.toContainText("国库");
  await p.keyboard.press("Escape");
  await click("礼");
  await click("乡里教化");
  await p.getByRole("button", { name: "施行" }).last().click();
  await expect(p.locator(".council footer")).toContainText("农书");
  await click("合卷");
  await click("退");
  if (await btn(p, "照办退堂").isVisible()) await click("照办退堂");
  await expect(p.getByTestId("career-ap")).toContainText("晌午");
  await click("衙门");
  await expect(p.getByRole("status").last()).toContainText("已经下班");
  await p.locator(".street-stories button").filter({ hasText: "灯棚" }).click();
  await snap(p, "event");
  await click("细问原委");
  await expect(p.locator(".event-choice").first()).toBeVisible();
  await snap(p, "reply");
  await p.keyboard.press("Escape");
  await restUntilDawn(p);
  await snap(p, "month");
  await expect(p.locator(".month-scroll dl div")).toHaveCount(6);
  await click("启程");
  await expect(p.getByTestId("career-ap")).toContainText("清晨");
});
test("游学分龄卡片、米铺与异地迁家", async ({ page: p }) => {
  const s = battleFixture("shops");
  await loadFull(p, s);
  const click = (n: string) => btn(p, n).click();
  await click("郊外");
  await p.locator(".face-row .face-card").first().click();
  await click("查看");
  await snap(p, "profile");
  await click("返回");
  await click("对话");
  await click("听下去");
  await snap(p, "talk");
  await click("告辞");
  await click("回城");
  await p.locator(".story-pin").click();
  await click("上前询问");
  await click("听下去");
  await snap(p, "rice");
  await p.locator(".scene-dialogue button").first().click();
  await click("办妥此事 · 一个时段");
  await click("地图");
  await click("直达京师");
  await click("添加行程");
  await restUntilDawn(p);
  await snap(p, "journey");
  await click("启程");
  await expect(btn(p, "自宅")).toHaveCount(0);
  await click("地图");
  await click("直达京师");
  p.once("dialog", (d) => d.accept());
  await p.locator(".move-home button").click();
  await click("自宅");
  await click("后院");
  await click("童安居");
  await snap(p, "room");
});
test("卧房、喜脉和分娩", async ({ page: p }) => {
  let s = battleFixture("bride");
  s.player.gender = "male";
  await loadFull(p, s);
  const click = (n: string) => btn(p, n).click();
  await click("自宅");
  await click("后院");
  await click("卧房");
  await click("妻妾名册");
  await p.locator(".register-names button").first().click();
  await snap(p, "bedroom");
  await click("花前月下");
  await expect(p.locator(".career-film h1")).toHaveText("有喜");
  await click("收下");
  s = battleFixture("birth");
  s.player.gender = "male";
  await p.reload();
  await loadFull(p, s);
  await restUntilDawn(p);
  await click("继续");
  await snap(p, "birth");
  await click("继续");
  await click("启程");
  await p.getByLabel("孩子姓名").fill("沈初晴");
  await click("写入家谱");
  await click("自宅");
  await click("后院");
  await click("童安居");
  await p.locator(".face-card").first().click();
  await expect(p.locator(".register-record h2")).toContainText("沈初晴");
  await snap(p, "child");
});
test("武官按令整军", async ({ page: p }) => {
  const s = battleFixture("camp-new");
  await loadFull(p, s);
  await btn(p, "军营").click();
  await p.locator(".face-card").first().click();
  await btn(p, "入帐议事").click();
  await btn(p, "兵").click();
  await btn(p, "请饷备粮").click();
  await p.getByLabel("申请军费").fill("500");
  await btn(p, "呈请批准拨款 · 署内同办").click();
  await p.keyboard.press("Escape");
  await btn(p, "兵").click();
  await btn(p, "另立新营").click();
  await p.getByRole("button", { name: /组建军团/ }).click();
  await expect(p.locator(".desk-body")).toContainText("已组建 1 / 1");
  await snap(p, "command");
  await btn(p, "合卷").click();
  await btn(p, "兵").click();
  await btn(p, "操练出征").click();
  await expect(p.locator(".career-window")).toContainText("新编第1营");
});
test("贡院全屏试艺与御前六汛", async ({ page: p }) => {
  test.setTimeout(85000);

  for (let i = 0; i <= 10; i++) {
    if ([1, 3, 4, 7, 9, 10].includes(i)) {
      if (i !== 1) await p.reload();
      await loadFull(p, battleFixture("exam" + i));
      if ([4, 7, 10].includes(i)) {
        await snap(p, "pre-" + i);
        await p.locator(".exam-intro button").last().click();
      }
      await expect(p.locator(".exam-stage")).toBeVisible();
      if (i === 3) await btn(p, "迎击墨雨").click();
      if (i === 9) await btn(p, "堤段0").click();
      if (i === 10) {
        await btn(p, "上游村落派工").click();
        await btn(p, "中游粮仓派工").click();
      }
      await snap(p, "exam-" + i);
      if (i === 10) {
        for (let j = 0; j < 6; j++) await btn(p, "开闸验堤").click();
        await btn(p, "交卷").click();
        await expect(btn(p, "领旨赴任")).toBeVisible();
      }
    }
  }
});

test("小窗口四季时令、深夜街头办事、旧卷月末断点", async ({ page: p }) => {
  await p.setViewportSize({ width: 1080, height: 680 });
  for (const [stamp, elapsed] of [
    ["夏", 2],
    ["秋", 5],
    ["冬", 8],
    ["春", 119],
  ] as const) {
    const s = fullFixture(5);
    s.voyage = { city: "linchuan", elapsed };
    s.ap = stamp === "春" ? 0 : 1;
    if (!s.ap) s.ui.panel = "month";
    await loadFull(p, s);
    if (stamp === "夏") {
      await p
        .locator(".street-stories button")
        .filter({ hasText: "灯棚" })
        .click();
      await btn(p, "细问原委").click();
      await p
        .locator(".event-choice")
        .first()
        .getByRole("button", { name: "采用此案" })
        .click();
    } else if (s.ap) await btn(p, "休息").click();
    await expect(p.locator(".month-scroll header strong")).toHaveText(stamp);
    await expect(p.locator(".month-scroll h1")).toHaveCSS(
      "white-space",
      "nowrap",
    );
    await snap(p, "season-" + elapsed);
    await btn(p, "启程").click();
    await expect(p.getByTestId("career-ap")).toContainText("清晨");
    await expect(p.locator(".career-window")).toHaveCount(0);
  }
});
test("相逢可直接交谈，人物卡翻页不更换当月名单", async ({ page: p }) => {
  const s = fullFixture(5);
  await loadFull(p, s);
  await p.locator(".street-stories button").filter({ hasText: "相逢" }).click();
  await expect(p.getByRole("dialog", { name: "对话" })).toBeVisible();
  await btn(p, "告辞").click();
  await btn(p, "返回").click();
  const cards = p.locator(".face-row .face-card b"),
    first = await cards.allInnerTexts();
  expect(first.length).toBeGreaterThan(0);
  const next = btn(p, "右翻人物卡");
  await expect(next).toBeVisible();
  await next.click();
  expect(await cards.allInnerTexts()).not.toEqual(first);
  await btn(p, "左翻人物卡").click();
  expect(await cards.allInnerTexts()).toEqual(first);
  await btn(p, "回城").click();
  await btn(p, "郊外").click();
  expect(await cards.allInnerTexts()).toEqual(first);
  await btn(p, "回城").click();
  await btn(p, "衙门").click();
  await expect(next).toHaveCount(0);
});

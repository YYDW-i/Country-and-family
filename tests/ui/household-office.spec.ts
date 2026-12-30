import { test, expect, type Page } from "@playwright/test";
import { loadFull, fullFixture, battleFixture } from "./full-fixtures";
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
      ".scene-dialogue,.career-stage,.local-portrait,.court-art,.film-art,.exam-stage,.event-scene",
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
    path: "test-results/v314/" + name + ".jpg",
    animations: "disabled",
    quality: 90,
  });
  const overflow = await p
    .locator(
      ".exam-stage,.exam-stage article,.scene-dialogue,.bureau-paper,.districts,.relative-detail,.character-sheet,.scene-head,.career-film article",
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
  await click("衙门");
  await snap(p, "gate");
  await p.locator(".face-row button").first().click();
  await click("升堂理事");
  await snap(p, "office");
  await expect(btn(p, "兵")).toHaveCount(0);
  await click("吏");
  await click("任职说明");
  await p.getByText("请调官吏", { exact: false }).first().click();
  await click("任县丞");
  await snap(p, "staff");
  await click("工");
  await p.getByText("招募工匠").first().click();
  await p
    .getByText("水渠", { exact: false })
    .filter({ has: p.locator("small") })
    .first()
    .click();
  await click("户");
  await expect(p.locator(".bureau-body")).toContainText("128");
  await snap(p, "economy");
  await click("退");
  await expect(p.getByTestId("career-ap")).toContainText("晌午");
  await click("衙门");
  await expect(p.getByRole("status").last()).toContainText("已经下班");
  await click("事件");
  await snap(p, "event");
  await click("细问原委");
  await expect(p.locator(".event-choice").first()).toBeVisible();
  await p.keyboard.press("Escape");
  await click("月末结算");
  await click("确认并进入下月");
  await snap(p, "month");
  await click("启程");
  await expect(p.getByTestId("career-ap")).toContainText("清晨");
});
test("游学分龄卡片、米铺与异地迁家", async ({ page: p }) => {
  const s = battleFixture("shops");
  await loadFull(p, s);
  const click = (n: string) => btn(p, n).click();
  await click("郊外");
  await p.locator(".face-row button").first().click();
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
  await click("进入下月");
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
  await p.locator(".mate-list button").first().click();
  await snap(p, "bedroom");
  await click("花前月下");
  await expect(p.locator(".career-film h1")).toHaveText("有喜");
  await click("收下");
  s = battleFixture("birth");
  s.player.gender = "male";
  await p.reload();
  await loadFull(p, s);
  await click("月末结算");
  await click("确认并进入下月");
  await click("继续");
  await snap(p, "birth");
  await click("继续");
  await click("启程");
  await click("自宅");
  await click("后院");
  await click("童安居");
  await p.locator(".face-card").first().click();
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
  await p.getByRole("button", { name: /组建军团/ }).click();
  await expect(p.locator(".bureau-body")).toContainText("已组建 1 / 1");
  await snap(p, "command");
  await btn(p, "训练 · 补员 · 调兵出征").click();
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

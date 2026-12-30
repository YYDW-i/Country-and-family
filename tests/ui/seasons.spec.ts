import { test, expect, type Page } from "@playwright/test";
import { fullFixture, loadFull } from "./full-fixtures";

const btn = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function snap(p: Page, id: string) {
  await p.locator(".mode-passage").waitFor({ state: "detached" });
  await p.mouse.move(0, 0);
  await p.locator(".career-toast").waitFor({ state: "hidden" });
  await p.evaluate(async () => {
    const images = [...document.images];
    for (const el of document.querySelectorAll(
      ".career-stage,.court-art,.room-ink,.coach-map,.local-portrait,.place-tiles button,.personal-scroll figure,.court-situation header,.career-window>header,.first-scroll",
    )) {
      for (const [, src] of getComputedStyle(el).backgroundImage.matchAll(
        /url\("([^"]+)"\)/g,
      )) {
        const image = new Image();
        image.src = src;
        images.push(image);
      }
    }
    await Promise.all(images.map((i) => i.decode()));
    await document.fonts.ready;
  });
  await p.screenshot({
    path: "test-results/v313/" + id + ".jpg",
    quality: 92,
    animations: "disabled",
  });
  const overflow = await p
    .locator(
      ".coach-map article,.scene-dialogue,.relative-detail,.street-room,.districts,.town-goals,.monthly-strip,.scene-head,.court-columns,.personal-scroll,.duty-desk",
    )
    .evaluateAll((els) =>
      els
        .filter(
          (x) =>
            x.scrollWidth > x.clientWidth + 2 ||
            x.getBoundingClientRect().right > innerWidth + 2,
        )
        .map((x) => x.className),
    );
  expect(overflow).toEqual([]);
}

test.use({ viewport: { width: 1366, height: 768 } });
test("四时游历与宅院对话，次月抵达京师，童生止步宫门", async ({ page: p }) => {
  const click = async (n: string) => btn(p, n).click();
  await p.goto("/");
  await click("自由模式");
  await click("福建");
  await click("入城游学");
  const time = p.getByTestId("career-ap");
  await expect(time).toContainText("清晨");
  await snap(p, "town");
  await click("自宅");
  await click("家中名册");
  await expect(p.getByRole("dialog")).toContainText("父亲");
  await p.keyboard.press("Escape");
  await click("后院");
  await snap(p, "garden");
  await click("卧房");
  await expect(p.locator(".estate-caption")).toContainText("尚未成家");
  await click("回城");
  await click("郊外");
  await snap(p, "river");
  await p.locator(".face-card").first().click();
  await snap(p, "guest");
  await click("对话");
  await click("听下去");
  await snap(p, "talk");
  await expect(time).toContainText("清晨");
  await click("撑起书架");
  await expect(time).toContainText("晌午");
  await click("回城");
  await click("地图");
  await click("直达京师");
  await snap(p, "map");
  await click("添加行程");
  await expect(time).toContainText("黄昏");
  await expect(p.locator(".street-title")).toContainText("晋江县");
  await p.keyboard.press("Control+s");
  await click("保存到手动槽1");
  await expect(p.locator(".career-toast")).toContainText("已保存");
  await p.reload();
  await click("自由模式");
  await click("读取生涯卷宗");
  await click("读取手动槽1");
  await expect(time).toContainText("黄昏");
  await click("休息");
  await expect(time).toContainText("黑夜");
  await click("休息");
  await expect(time).toContainText("清晨");
  await expect(p.getByTestId("career-date")).toContainText("二月");
  await expect(p.locator(".street-title")).toContainText("京师");
  await click("启程");
  await snap(p, "capital");
  await click("皇城");
  await p.locator(".face-card").first().click();
  await expect(p.locator(".scene-dialogue")).toContainText("正三品");
  await snap(p, "locked");
  await click("告辞");
  await click("回城");
  await click("衙门");
  await expect(btn(p, "验引入场")).toHaveCount(0);
});
test("本月本地验引，跨城考点与错地拦截", async ({ page: p }) => {
  const click = async (n: string) => btn(p, n).click();
  await p.goto("/");
  await click("自由模式");
  await click("福建");
  await click("入城游学");
  await click("衙门");
  await expect(btn(p, "验引入场")).toHaveCount(0);
  await click("回城");
  await click("街市");
  await p.getByRole("button", { name: /听书/ }).click();
  await click("进入下月");
  if (await btn(p, "启程").isVisible()) await click("启程");
  await click("考历");
  await expect(btn(p, "入场应试")).toHaveCount(0);
  await click("返回城镇");
  await click("贡院");
  await expect(btn(p, "验引入场")).toHaveCount(0);
  await snap(p, "hall");
  await click("回城");
  await click("衙门");
  await snap(p, "gate");
  p.once("dialog", (dialog) => dialog.dismiss());
  await click("进入下月");
  if (await btn(p, "启程").isVisible()) await click("启程");
  await expect(p.getByTestId("career-date")).toContainText("二月");
  await p.locator(".face-card").first().click();
  await click("对话");
  await click("验引入场");
  await click("入场应试");
  for (const word of ["敏而", "好学", "不耻", "下问"]) await click(word);
  await click("交卷");
  await expect(p.locator(".sitting")).toContainText("泉州府署");
  await snap(p, "dates");
  await click("地图行程");
  await snap(p, "prefecture");
  await click("添加行程");
  await click("返回城镇");
  await expect(p.getByTestId("career-ap")).toContainText("黄昏");
  await click("进入下月");
  if (await btn(p, "启程").isVisible()) await click("启程");
  await expect(p.getByTestId("career-date")).toContainText("泉州府");
  await click("衙门");
  await expect(btn(p, "验引入场")).toHaveCount(0);
  await click("进入下月");
  if (await btn(p, "启程").isVisible()) await click("启程");
  await click("衙门");
  await p.locator(".face-card").first().click();
  await expect(p.locator(".scene-dialogue")).toContainText("洞察4点");
  await click("告辞");
  await click("回城");
  await expect(btn(p, "验引入场")).toHaveCount(0);
  await click("书斋");
  await snap(p, "books");
  await p.getByRole("button", { name: /辨义明理/ }).click();
  await p.getByRole("button", { name: /在呈文中标明/ }).click();
  await click("研习完毕");
  await click("返回城镇");
  await click("衙门");
  await p.locator(".face-card").first().click();
  await click("对话");
  await expect(btn(p, "验引入场")).toBeVisible();
});
test("高官任内启程，下月进京，实职通过宫门", async ({ page: p }) => {
  const s = fullFixture(17);
  s.treasury.household = 200;
  s.expansion!.government.locationId = "linchuan";
  await loadFull(p, s);
  await btn(p, "地图").click();
  await p.locator(".route-cities button").filter({ hasText: "京师" }).click();
  await btn(p, "添加行程").click();
  await expect(p.getByTestId("career-date")).not.toContainText("京城");
  await btn(p, "月末结算").click();
  await btn(p, "确认并进入下月").click();
  await btn(p, "启程").click();
  await expect(btn(p, "皇城")).toBeVisible();
  await btn(p, "皇城").click();
  await p.locator(".face-card").first().click();
  await snap(p, "palace");
  await btn(p, "入朝议事").click();
  await expect(p.getByRole("dialog", { name: "朝廷局势" })).toContainText(
    "王朝稳定",
  );
});

test("低阶官员到京仍受门禁", async ({ page: p }) => {
  const s = fullFixture();
  s.expansion!.government.locationId = "capital";
  s.ui.scene = "town";
  await loadFull(p, s);
  await btn(p, "皇城").click();
  await p.locator(".face-card").first().click();
  await expect(p.getByRole("dialog")).toContainText("宫门禁行");
  await expect(btn(p, "入朝议事")).toHaveCount(0);
});

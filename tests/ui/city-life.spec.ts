import { test, expect, type Page } from "@playwright/test";
import { fullFixture, battleFixture, loadFull } from "./full-fixtures";

const btn = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function snap(p: Page, id: string) {
  await expect(p.locator(".mode-passage")).toHaveCount(0);
  await p.mouse.move(0, 0);
  await p.locator(".career-toast").waitFor({ state: "hidden" });
  await p.evaluate(async () => {
    const images = [...document.images];
    for (const el of document.querySelectorAll(
      ".career-stage,.local-portrait,.place-tiles button,.personal-scroll figure,.court-situation header,.career-window>header,.first-scroll",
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
    path: "test-results/v312/" + id + ".jpg",
    quality: 92,
    animations: "disabled",
  });
  const overflow = await p
    .locator(
      ".street-room,.districts,.town-goals,.monthly-strip,.scene-head,.court-columns,.personal-scroll,.duty-desk",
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
test("入城游学，陪伴父母、探访、街市和考历共享日期与家财", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 1366, height: 768 });
  await p.goto("/");
  await expect(btn(p, "自由模式")).toHaveCSS("outline-style", "none");
  await snap(p, "menu");
  await btn(p, "自由模式").click();
  await btn(p, "福建").click();
  await btn(p, "入城游学").click();
  await expect(p.locator(".street-title")).toContainText("晋江县");
  await snap(p, "town");
  await btn(p, "个人属性").click();
  await expect(p.getByRole("dialog")).toContainText("基本资料");
  await snap(p, "profile");
  await p.keyboard.press("Escape");
  await btn(p, "自宅").click();
  await p.locator(".face-card").first().click();
  await btn(p, "陪伴").first().click();
  await expect(p.locator(".relative-detail").first()).toContainText("亲情 75");
  await snap(p, "home");
  await btn(p, "回城").click();
  await btn(p, "街市").click();
  await btn(p, "代写家书 · 家财 +4").click();
  await expect(p.locator(".player-tablet")).toContainText("34 两");
  await expect(btn(p, "人物")).toHaveCount(0);
  await snap(p, "friend");
  await p.locator(".face-card").first().click();
  await btn(p, "对话").click();
  await btn(p, "听下去").click();
  await btn(p, "撑起书架").click();
  await btn(p, "回城").click();
  await btn(p, "郊外").click();
  const tale = await p.locator(".story-pin b").innerText();
  await p.locator(".story-pin").click();
  await btn(p, "上前询问").click();
  await btn(p, "听下去").click();
  await p.locator(".scene-dialogue button").first().click();
  await btn(p, "办妥此事 · 一个时段").click();
  await btn(p, "启程").click();
  await btn(p, "考历").click();
  await expect(p.locator(".sitting")).toContainText("本月开考");
  await btn(p, "返回城镇").click();
  await btn(p, "书斋").click();
  await expect(p.getByRole("heading", { name: "静心书斋" })).toBeVisible();
  await btn(p, "返回城镇").click();
  await btn(p, "个人属性").click();
  await btn(p, "履历").click();
  await expect(p.getByRole("dialog")).toContainText(tale);
});
test("从军异地驻防时可去街市，入帐后仍可返回", async ({ page: p }) => {
  await p.setViewportSize({ width: 1120, height: 760 });
  await p.goto("/");
  await btn(p, "自由模式").click();
  await p.getByRole("button", { name: /从军/ }).click();
  await btn(p, "投身行伍").click();
  await snap(p, "barracks-town");
  await expect(btn(p, "自宅")).toHaveCount(0);
  await btn(p, "街市").click();
  await btn(p, "代写家书 · 家财 +4").click();
  await btn(p, "回城").click();
  await btn(p, "军营").click();
  await btn(p, "议事帐").click();
  await expect(p.locator(".camp-letter")).toContainText("第 2 时段");
  await btn(p, "返回城镇").click();
  await btn(p, "习武").click();
  await expect(p.locator(".drill-bank")).toBeVisible();
});
test("衙门上值、高官局势与军官营帐", async ({ page: p }) => {
  await p.setViewportSize({ width: 1366, height: 768 });
  const walkthrough = (s: ReturnType<typeof fullFixture>) => {
    s.player.name = "沈知行";
    s.player.gender = "male";
    return loadFull(p, s);
  };
  await walkthrough(fullFixture(0));
  await expect(btn(p, "局势")).toHaveCount(0);
  await btn(p, "衙门").click();
  await p.locator(".face-card").first().click();
  await btn(p, "升堂理事").click();
  await snap(p, "duty");
  await btn(p, "退").click();
  await snap(p, "official-town");
  await walkthrough(fullFixture(17));
  await btn(p, "局势").click();
  await expect(p.getByRole("dialog")).toContainText("王朝稳定");
  await snap(p, "court");
  await btn(p, "官职").click();
  await expect(p.locator(".office-roll")).not.toContainText("npc-office");
  await expect(p.locator(".office-roll")).toContainText("知府");
  await expect(p.locator(".office-roll")).toContainText("兵部侍郎");
  await expect(p.locator(".office-roll section")).toHaveCount(3);
  await snap(p, "offices");
  await btn(p, "权柄").click();
  await expect(p.getByRole("dialog")).toContainText("政治支持");
  await walkthrough(battleFixture("camp-new"));
  await btn(p, "军营").click();
  await p.locator(".face-card").first().click();
  await btn(p, "入帐议事").click();
  await snap(p, "tent");
});
test("训练军团按双方独立增减，兵力总数守恒且部署可回读", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 1366, height: 768 });
  await p.goto("/");
  await btn(p, "战场训练营").click();
  await btn(p, "单机模式").click();
  await btn(p, "临川会战").click();
  const count = p.getByRole("combobox", { name: "军团数量", exact: true });
  await btn(p, "增加军团").click();
  await expect(count).toHaveValue("7");
  await snap(p, "muster");
  await btn(p, "敌方军团").click();
  await count.selectOption("3");
  await btn(p, "我方军团").click();
  await expect(count).toHaveValue("7");
  await expect(p.locator(".setup-summary")).toContainText("18,000");
  await btn(p, "完成配置，进入部署").click();
  await expect(p.locator(".roster-summary")).toContainText("7");
  await btn(p, "军营").click();
  await btn(p, "敌方军团").click();
  await expect(count).toHaveValue("3");
});
test("自由模式获授权的军团可以在部署时分兵", async ({ page: p }) => {
  await loadFull(p, battleFixture());
  await expect(p.locator(".war-desk .roster")).toBeVisible();
  const count = p.getByRole("combobox", { name: "军团数量", exact: true });
  const n = Number(await count.inputValue());
  await btn(p, "增加军团").click();
  await expect(count).toHaveValue(String(n + 1));
  await snap(p, "free-muster");
  await p.keyboard.press("Control+s");
  await btn(p, "保存到手动槽1").click();
  await expect(p.locator(".career-toast")).toContainText("已保存");
});

test("汉中守城只整编本国军团，在大本营从户籍征新兵", async ({ page: p }) => {
  await p.setViewportSize({ width: 1366, height: 768 });
  await p.goto("/");
  const json = await p.evaluate(async () => {
    const path = "/src/kingdoms/realm.ts",
      save = "/src/persistence/save.ts";
    const { beginBattle, createRealm } = await import(/* @vite-ignore */ path);
    const { serialize } = await import(/* @vite-ignore */ save);
    const r = createRealm("shu");
    r.threat = { from: "长安", to: "汉中" };
    return serialize(beginBattle(r, "长安", "汉中", true));
  });
  await btn(p, "战场训练营").click();
  await btn(p, "读取存档").click();
  await p.getByLabel("导入存档文件").setInputFiles({
    name: "汉中守城.json",
    mimeType: "application/json",
    buffer: Buffer.from(json),
  });
  await expect(p.locator(".realm-muster")).toContainText("本季可征新兵");
  await expect(btn(p, "敌方军团")).toHaveCount(0);
  await expect(p.getByLabel("敌方初始金钱")).toHaveCount(0);
  await btn(p, "增加军团").click();
  await snap(p, "defense");
  await btn(p, "完成配置，进入部署").click();
  await btn(p, "开始战役").click();
  await btn(p, "暂停战役").click();
  await btn(p, "大本营").click();
  await expect(p.getByRole("dialog")).toContainText("百姓入伍均为新兵");
  await p.getByLabel("招募人数").fill("300");
  await snap(p, "levy");
  await p.locator(".levy-confirm").click();
  await expect(p.locator(".army-card.selected")).toContainText("300");
  await btn(p, "大本营").click();
  await expect(p.getByRole("dialog")).toContainText("本战已征 300 人");
});

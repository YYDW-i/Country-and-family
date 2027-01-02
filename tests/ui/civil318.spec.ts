import { test, expect, type Page } from "@playwright/test";
import { fullFixture, loadFull } from "./full-fixtures";
test.use({ viewport: { width: 1366, height: 768 } });
const click = async (p: Page, ...labels: string[]) => {
  for (const name of labels)
    await p.getByRole("button", { name, exact: true }).click();
};
async function office(p: Page) {
  await click(p, "衙门");
  await p.locator(".face-row button").first().click();
  await click(p, "升堂理事");
}
async function shot(p: Page, name: string) {
  await p.mouse.move(0, 0);
  await p.locator(".career-toast").first().waitFor({ state: "hidden" });
  await p.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images].map((x) => x.decode().catch(() => {})),
    );
  });
  await p.screenshot({
    path: "test-results/v318/" + name + ".jpg",
    animations: "disabled",
    quality: 91,
  });
}
test("库银转入后退堂，古道寻珍与背包交易", async ({ page: p }) => {
  const s = fullFixture(5);
  s.treasury.household = 131234;
  await loadFull(p, s);
  await office(p);
  await click(p, "衙门库银");
  await expect(p.locator(".purse-sheet")).toContainText("13.1234万");
  await p.getByLabel("银两", { exact: true }).fill("1");
  await click(p, "核对款项");
  await shot(p, "purse");
  await click(p, "确认支援公库 1 两");
  await click(p, "退", "古道寻珍", "细问原委", "开始");
  await expect(p.locator(".trail-grid button")).toHaveCount(48);
  await p.keyboard.press("ArrowRight");
  await expect(p.locator(".trail-game")).toContainText("29 步");
  await shot(p, "trail");
  await click(p, "返回", "街市");
  await p.locator(".face-row .face-card").first().click();
  await click(p, "查看");
  await expect(p.locator(".bio-box")).toBeVisible();
  await shot(p, "profile");
  await click(p, "返回", "购买");
  await p.locator(".item-grid button").first().click();
  await expect(p.locator(".item-grid button").first()).toBeDisabled();
  await shot(p, "market");
  await click(p, "返回", "个人属性", "背包");
  await expect(p.locator(".personal-scroll")).toContainText("随身背包");
});
test("巡抚选将、出兵、图上查敌，查看吏部实职和朝堂官职", async ({
  page: p,
}) => {
  await loadFull(p, fullFixture(13));
  await office(p);
  await click(p, "吏", "推荐人才", "确认举荐", "确认招募");
  await expect(p.locator(".staff-list")).toContainText("县令");
  await shot(p, "staff");
  await click(p, "合卷", "兵", "征召士兵");
  await p.getByLabel("办理人数").fill("500");
  await click(p, "确认征召士兵");
  await p.locator(".expedition nav").getByText("组建军团").click();
  await p.getByLabel("集团军名").fill("永靖军");
  await click(p, "出兵");
  await expect(p.locator(".exp-army")).toHaveCount(1);
  await p.locator(".exp-army").first().click();
  await expect(p.locator(".exp-command")).toContainText("主帅");
  await shot(p, "front");
  await p.locator(".expedition nav").getByText("侦察前线").click();
  await p.locator(".exp-enemy").first().click();
  await expect(p.locator(".exp-command")).toContainText("内部收买");
  await shot(p, "scout");
  await click(p, "合卷", "局势", "官职");
  await p
    .locator(".court-lists nav")
    .getByText("户部", { exact: true })
    .click();
  await expect(p.locator(".official-cards")).toContainText("户部尚书");
  await shot(p, "court");
});
test("总督两省八县同图，切换辖省时保留两边军情", async ({ page: p }) => {
  await loadFull(p, fullFixture(15));
  await office(p);
  await click(p, "兵", "调兵遣将");
  await expect(p.locator(".exp-town")).toHaveCount(8);
  await expect(p.locator(".exp-enemy")).toHaveCount(2);
  await p.getByLabel("辖省").selectOption("福建");
  await expect(p.locator(".exp-atlas[data-current=true]")).toContainText(
    "福建",
  );
  await shot(p, "dual");
});
for (const [month, name] of [
  [2, "元宵灯会"],
  [5, "五月竞渡"],
] as const) {
  test(name + "按时开场", async ({ page: p }) => {
    const s = fullFixture(5);
    s.voyage = { city: "linchuan", elapsed: month - 1 };
    await loadFull(p, s);
    await office(p);
    await click(p, name, "细问原委", "开始");
    if (month === 2) {
      await shot(p, "lights");
      for (let j = 0; j < 5; j++) {
        await p.locator(".light-fair button").first().click();
        await click(p, j === 4 ? "看彩头" : "下一盏");
      }
      await click(p, "收下回礼");
      await expect(p.getByRole("button", { name })).toHaveCount(0);
    } else {
      await p.keyboard.press("ArrowRight");
      await p.waitForTimeout(1600);
      await click(p, "暂停");
      await shot(p, "dragon");
      await click(p, "继续竞渡");
      await expect(p.getByRole("button", { name: "收下回礼" })).toBeVisible({
        timeout: 32000,
      });
      await click(p, "收下回礼");
    }
  });
}
test("换月后宣读平调任书，到任后仍用地图寻找自宅", async ({ page: p }) => {
  const s = JSON.parse(
    (await import("node:fs")).readFileSync(
      ".superpowers/free-full/ui/ready-for-zhou.json",
      "utf-8",
    ),
  );
  await loadFull(p, s);
  await click(p, "任用");
  await p.locator("summary").filter({ hasText: "同职平调" }).click();
  await p.getByRole("button", { name: /申请平调.*永安/ }).click();
  await p.keyboard.press("Escape");
  await click(p, "自宅", "睡一整天", "继续", "启程");
  await expect(p.locator(".commission")).toContainText("奉旨平调");
  await shot(p, "transfer");
  await click(p, "继续", "继续", "收下");
  await expect(
    p.getByRole("button", { name: "自宅", exact: true }),
  ).toHaveCount(0);
  await click(p, "地图");
  await expect(p.locator("svg[aria-label='自宅']")).not.toHaveCount(0);
});

import { expect, test, type Page } from "@playwright/test";
import { battleFixture, fullFixture, loadFull } from "./full-fixtures";

test.use({ viewport: { width: 1366, height: 768 } });
const btn = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function click(p: Page, ...labels: string[]) {
  for (const label of labels) await btn(p, label).click();
}

async function snap(p: Page, name: string) {
  await p.mouse.move(0, 0);
  await p.locator(".career-toast").first().waitFor({ state: "hidden" });
  await p.evaluate(async () => {
    const images = [...document.images];
    for (const el of document.querySelectorAll(
      ".career-stage,.court-art,.local-portrait",
    )) {
      for (const [, url] of getComputedStyle(el).backgroundImage.matchAll(
        /url\("([^"]+)"\)/g,
      )) {
        const img = new Image();
        img.src = url;
        images.push(img);
      }
    }
    await Promise.all(images.map((im) => im.decode()));
    await document.fonts.ready;
  });
  await p.screenshot({
    path: "test-results/v319/" + name + ".jpg",
    animations: "disabled",
    quality: 92,
  });
}

async function expectRegister(p: Page, name: string) {
  const view = p.viewportSize()!;
  await expect(p.locator(".scene-head")).toBeHidden();
  expect(await p.locator(".family-register").boundingBox()).toEqual({
    x: 0,
    y: 0,
    ...view,
  });
  await expect(p.locator(".register-names [aria-pressed=true]")).toContainText(
    name,
  );
  await expect(p.locator(".register-record h2")).toContainText(name);
  const portrait = await p
    .getByRole("img", { name: name + "肖像" })
    .boundingBox();
  const actions = await p.locator(".register-actions").boundingBox();
  const roster = await p.locator(".register-roster").boundingBox();
  expect(portrait!.x + portrait!.width / 2).toBeLessThan(actions!.x);
  expect(actions!.x + actions!.width).toBeLessThan(roster!.x);
  const clipped = await p
    .locator(
      ".register-record, .register-actions, .register-roster, .register-page footer, .family-register button",
    )
    .evaluateAll((els) =>
      els
        .filter(
          (el) =>
            el.scrollWidth > el.clientWidth + 2 ||
            el.getBoundingClientRect().right > innerWidth + 1 ||
            el.getBoundingClientRect().bottom > innerHeight + 1,
        )
        .map((el) => el.className),
    );
  expect(clipped).toEqual([]);
}

function familyFixture() {
  const s = fullFixture(5);
  s.player.gender = "male";
  s.player.age = 36;
  const l = s.expansion!.life;
  const spouses = ["person-6", "person-8", "person-1"];
  spouses.forEach((id, i) => {
    const p = s.people.find((x) => x.id === id)!;
    p.age = 34 - i * 3;
    p.met = true;
    l.family.push({
      id: "spouse-" + id,
      name: p.name,
      relation: "spouse",
      age: p.age,
      health: 90 + i,
      affection: 86 - i * 6,
      location: l.familyHome,
      alive: true,
      education: null,
      educationMonths: 0,
      adultPersonId: p.id,
      companionMonth: 1,
    });
  });
  const names = ["沈知远", "沈知夏", "沈知行", "沈知微", "沈知月"];
  names.forEach((name, i) => {
    l.family.push({
      id: "child-" + ++l.childSequence,
      name,
      relation: "child",
      gender: i === 0 || i === 2 ? "male" : "female",
      age: [12, 8, 4, 3, 1][i],
      health: 92,
      affection: 72 + i,
      location: l.familyHome,
      alive: true,
      education: i < 2 ? "literature" : null,
      educationMonths: i < 2 ? 15 : 0,
      adultPersonId: null,
      motherId: "spouse-" + spouses[i % 3],
      companionMonth: 1,
    });
  });
  return s;
}

test("卧房全屏切换妻妾，排序不改变身份和互动对象", async ({ page: p }) => {
  await loadFull(p, familyFixture());
  await click(p, "自宅", "后院", "卧房", "妻妾名册");
  await expectRegister(p, "宋明仪");
  await p.locator(".register-names button").nth(1).click();
  await expectRegister(p, "杨望舒");
  await snap(p, "bedroom");
  await click(p, "按年龄排序");
  await expect(p.locator(".register-names button").last()).toContainText(
    "妻宋明仪",
  );
  await expectRegister(p, "杨望舒");
  await click(p, "子女");
  await expect(p.locator(".register-record [role=status]")).toContainText(
    "沈知夏",
  );
  await click(p, "陪伴游玩");
  await expect(p.locator(".career-film")).toContainText("杨望舒");
  await p.keyboard.press("Escape");
  await expectRegister(p, "杨望舒");
  await expect(p.locator(".register-record dl")).toContainText("亲情92");
  await p.keyboard.press("Escape");
  await expect(btn(p, "妻妾名册")).toBeVisible();
});

test("童安居分列儿女，切换教养、陪伴和返回时保持所选亲人", async ({
  page: p,
}) => {
  await loadFull(p, familyFixture());
  await click(p, "自宅", "后院", "童安居", "女儿列表");
  await expect(p.locator(".register-names button")).toHaveCount(3);
  await expectRegister(p, "沈知夏");
  await snap(p, "children");
  await p.setViewportSize({ width: 1024, height: 640 });
  await p.locator(".register-names button").nth(1).click();
  await expectRegister(p, "沈知微");
  await click(p, "经商 · 3 两");
  await expect(p.locator(".register-record dl")).toContainText("教养经商");
  await click(p, "返回童安居", "儿子列表");
  await expect(p.locator(".register-names button")).toHaveCount(2);
  await expectRegister(p, "沈知远");
  await click(p, "陪伴");
  await expect(p.locator(".register-record dl")).toContainText("亲情82");
  await click(p, "返回童安居");
  await p.locator(".face-card").filter({ hasText: "沈知行" }).click();
  await expectRegister(p, "沈知行");
});

test("游学时空册可退，多页子女名册可翻页", async ({ page: p }) => {
  await p.setViewportSize({ width: 1080, height: 680 });
  const s = battleFixture("shops"),
    l = s.expansion!.life;
  for (const ch of "甲乙丙丁戊己庚辛") {
    l.family.push({
      ...l.family[0],
      id: "child-" + ++l.childSequence,
      name: "陆" + ch,
      gender: "male",
      age: 15 - l.childSequence,
      relation: "child",
    });
  }
  await loadFull(p, s);
  await click(p, "自宅", "后院", "卧房", "妻妾名册");
  await expect(p.locator(".register-empty")).toContainText("尚未成家");
  await p.keyboard.press("Escape");
  await click(p, "后院", "童安居", "女儿列表");
  await expect(p.locator(".register-empty")).toContainText("尚无女儿");
  await click(p, "返回童安居", "儿子列表", "下一页");
  await expectRegister(p, "陆辛");
  await click(p, "上一页");
  await expectRegister(p, "陆甲");
});

async function cardNames(p: Page) {
  const names: string[] = [];
  const cards = p.locator(
    ".face-row .face-card [role=img],.face-row .face-card img",
  );
  await expect(cards.first()).toBeVisible();
  const next = btn(p, "右翻人物卡");
  const pages = Number(
    (await next.count())
      ? (await next.getAttribute("title"))!.match(/\/ (\d+)/)![1]
      : 1,
  );
  for (let i = 0; i < pages; i++) {
    names.push(
      ...(await cards.evaluateAll((els) =>
        els.map(
          (el) => el.getAttribute("aria-label") ?? el.getAttribute("alt")!,
        ),
      )),
    );
    if (pages > 1) await next.click();
  }
  return names;
}
for (const early of [true, false]) {
  test(
    (early ? "游学" : "任官") +
      "客栈与街市、郊外名单互斥，右侧用餐、住店和人物互动可用",
    async ({ page: p }) => {
      if (!early) await p.setViewportSize({ width: 1080, height: 680 });
      const s = early ? battleFixture("shops") : fullFixture(5);
      await loadFull(p, s);
      const names: string[] = [];
      for (const site of ["街市", "郊外", "客栈"]) {
        await click(p, site);
        const locals = await cardNames(p);
        expect(locals.length).toBeGreaterThan(0);
        names.push(...locals);
        if (site !== "客栈") await click(p, "回城");
      }
      expect(new Set(names).size).toBe(names.length);
      await expect(p.locator(".career-stage")).toHaveCSS(
        "background-image",
        /travellers-inn/,
      );
      for (const label of ["用餐 · 2 两", "住店 · 6 两"]) {
        const box = await btn(p, label).boundingBox();
        expect(box!.x).toBeGreaterThan(p.viewportSize()!.width * 0.75);
      }
      if (early) await snap(p, "inn");
      await p.locator(".face-row .face-card").first().click();
      await click(p, "查看", "返回", "对话");
      await expect(p.getByRole("dialog", { name: "对话" })).toBeVisible();
      await p.keyboard.press("Escape");
      await expect(p.locator(".conversation")).toBeVisible();
      await p.keyboard.press("Escape");
      await expect(p.locator(".face-row")).toBeVisible();
      await click(p, "用餐 · 2 两");
      await expect(p.locator(".career-film")).toContainText("炉边新炊");
      await click(p, "收下");
      await expect(p.getByTestId("career-ap")).toContainText("晌午");
      await click(p, "住店 · 6 两");
      await expect(p.locator(".career-film")).toContainText("客舍听雨");
      await click(p, "继续", "启程");
      await expect(p.getByTestId("career-ap")).toContainText("清晨");
      await expect(btn(p, "客栈")).toBeVisible();
    },
  );
}

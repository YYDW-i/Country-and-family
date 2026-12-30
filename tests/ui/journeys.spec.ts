import { test, expect, type Page } from "@playwright/test";
import playCivil from "../../scripts/play-civil.cjs";
import { loadFull, battleFixture } from "./full-fixtures";
const btn = (p: Page, name: string | RegExp) =>
  p.getByRole("button", { name, exact: typeof name === "string" });
async function snap(p: Page, title: string) {
  await p.locator(".mode-passage").waitFor({ state: "detached" });
  await p
    .locator(
      ".origin-screen,.first-scroll,.sitting,.scholar-desk>aside,.study-cards button,.paper-room",
    )
    .evaluateAll(async (nodes) => {
      const srcs = nodes.flatMap((node) =>
        Array.from(
          getComputedStyle(node).backgroundImage.matchAll(/url\("([^"]+)"\)/g),
          (m) => m[1],
        ),
      );
      await Promise.all(
        [...srcs, ...Array.from(document.images, (img) => img.src)]
          .filter(Boolean)
          .map((src) => {
            const img = new Image();
            img.src = src;
            return img.decode();
          }),
      );
    });
  await p.mouse.move(2, 2);
  await p.screenshot({
    path: "test-results/v311/" + title + ".jpg",
    quality: 90,
    animations: "disabled",
  });
  expect(
    await p
      .locator(
        ".first-scroll,.origin-screen,.scholar-desk,.paper-room,.camp-drills,.wilds",
      )
      .evaluateAll((nodes) =>
        nodes
          .filter(
            (n) =>
              n.scrollWidth - n.clientWidth > 2 ||
              n.scrollHeight - n.clientHeight > 4,
          )
          .map((n) => n.className),
      ),
  ).toEqual([]);
}
test("两京十三省择籍、独立书斋和定期赴试", async ({ page: p }) => {
  test.setTimeout(165000);
  await p.setViewportSize({ width: 1366, height: 768 });
  await p.goto("/");
  await btn(p, "自由模式").click();
  await expect(p.locator(".mode-passage.free")).toHaveCount(1);
  await expect(p.locator(".prefecture")).toHaveCount(15);
  await expect(p.getByText("性别", { exact: true })).toHaveCount(0);
  await btn(p, "福建").click();
  await expect(p.locator(".map-foot")).toContainText("泉州");
  await snap(p, "atlas");
  await btn(p, "入城游学").click();
  await btn(p, "考历").click();
  await snap(p, "dates");
  await expect(btn(p, "入场应试")).toHaveCount(0);
  await btn(p, "前往书斋").click();
  await expect(btn(p, "入场应试")).toHaveCount(0);
  await snap(p, "books");
  await btn(p, "返回考历").click();
  await p.reload();
  await btn(p, "自由模式").click();
  await playCivil(p, async (i) => {
    if (i === "triple") {
      await p.locator(".triple-rings").waitFor();
      await p.locator(".career-film.triple .film-art").evaluate(async (el) => {
        const img = new Image();
        img.src = getComputedStyle(el).backgroundImage.slice(5, -2);
        await img.decode();
      });
      await p.evaluate(() => {
        for (const a of document.getAnimations())
          if (Number.isFinite(a.effect?.getComputedTiming().endTime))
            a.finish();
      });
      await p.screenshot({ path: "test-results/v314/triple.jpg", quality: 90 });
    }
    if (i === 1 || i === 2 || i === 3) {
      await expect(btn(p, /沙盘理政/)).toHaveCount(0);
      await snap(p, ["", "maze", "seal", "rain"][i]);
      if (i === 3) {
        await btn(p, "迎击墨雨").click();
        await p.keyboard.press("ArrowRight");
        await expect(p.locator(".ink-sky canvas")).toBeVisible();
        await expect(p.locator(".exam-stage")).toContainText(/墨雨 [1-9]/);
        await btn(p, "暂歇").click();
        await btn(p, "重新作答").click();
      }
    }
  });
  await expect(p.getByTestId("career-ap")).toHaveText(/清晨/);
});
test("异乡投军、军中小事与队友作战", async ({ page: p }) => {
  await p.setViewportSize({ width: 1366, height: 768 });
  await p.goto("/");
  await btn(p, "自由模式").click();
  await btn(p, /从军/).click();
  await btn(p, "浙江").click();
  await snap(p, "post");
  await btn(p, "投身行伍").click();
  await btn(p, "军营").click();
  await btn(p, "议事帐").click();
  await expect(p.locator(".march-seal")).toContainText("宁波");
  await snap(p, "barracks");
  await btn(p, /缝两双鞋底/).click();
  await expect(p.locator(".squad-info")).toContainText("情谊 1");
  await btn(p, /伙房帮厨/).click();
  await btn(p, /接过老兵的角弓/).click();
  await snap(p, "dispatch");
  await btn(p, "披甲出战").click();
  await expect(p.locator('[data-actor="陆青"]')).toBeVisible();
  await expect(btn(p, /引弓/)).toContainText("13");
  await p.keyboard.down("d");
  await expect(p.locator('[data-actor="我"]')).toHaveAttribute(
    "data-action",
    "walk",
  );
  await snap(p, "field");
  await p.keyboard.down("j");
  await expect(p.locator('[data-actor="我"]')).toHaveAttribute(
    "data-action",
    "attack",
  );
  await p.keyboard.up("d");
  await p.keyboard.up("j");
  await snap(p, "strike");
});
test("天下图和部署过场、朱红军营与战时设置", async ({ page: p }) => {
  test.setTimeout(60000);
  await p.setViewportSize({ width: 1366, height: 768 });
  await p.goto("/");
  await btn(p, "战场训练营").click();
  await btn(p, "世界模式").click();
  await expect(p.locator(".mode-passage.world")).toHaveCount(1);
  await p.reload();
  await btn(p, "战场训练营").click();
  await btn(p, "单机模式").click();
  await btn(p, "临川会战").click();
  await expect(p.locator(".training-camp")).toBeVisible();
  await snap(p, "war-camp");
  await btn(p, "完成配置，进入部署").click();
  await expect(p.locator(".mode-passage.deployment")).toHaveCount(1);
  await snap(p, "deployment");
  await btn(p, "开始战役").click();
  await p.getByTitle("设置", { exact: true }).click();
  await expect(p.getByRole("heading", { name: "战场设置" })).toBeVisible();
  await snap(p, "sound");
  await p.getByRole("slider", { name: "音乐音量" }).press("ArrowLeft");
  await btn(p, "返回战场").click();
  await expect(p.locator(".audio-scroll")).toHaveCount(0);
});
test("伍长随队护粮，可用键鼠传令", async ({ page: p }) => {
  await p.setViewportSize({ width: 1366, height: 768 });
  await loadFull(p, battleFixture("patrol"));
  await expect(p.locator(".patrol-list span")).toHaveCount(2);
  await p.keyboard.press("q");
  await expect(btn(p, /突击/)).toBeVisible();
  await btn(p, /突击/).click();
  await expect(btn(p, /护卫/)).toBeVisible();
  await snap(p, "squad");
});

import { test, expect, type Page } from "@playwright/test";
const btn = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const snap = async (p: Page, name: string) => {
  await p.mouse.move(2, 2);
  await p.screenshot({ path: "test-results/v35-" + name + ".png" });
};
test("图卷菜单、独立配乐开关与离线曲目切换", async ({ page: p }) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.addInitScript(() => {
    const base = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (
      ...args: Parameters<typeof base>
    ) {
      if (this.loop && this.buffer) {
        document.body.dataset.bgm = Math.round(this.buffer.duration).toString();
        this.addEventListener("ended", () => {
          document.body.dataset.stopped = "1";
        });
      }
      return base.apply(this, args);
    };
  });
  await p.goto("/");
  await btn(p, "设置").click();
  const music = p.getByRole("checkbox", { name: "开启背景音乐" });
  await music.check();
  await expect(p.locator("body")).toHaveAttribute("data-bgm", "64");
  await expect(
    p.getByRole("checkbox", { name: "开启军令鼓音" }),
  ).not.toBeChecked();
  await p.getByRole("slider", { name: "音乐音量" }).press("ArrowLeft");
  await snap(p, "sound");
  await p.reload();
  await btn(p, "设置").click();
  await expect(music).toBeChecked();
  await expect(p.getByRole("slider", { name: "音乐音量" })).toHaveValue("34");
  await p.getByLabel("背景曲目").selectOption("battle");
  await expect(p.locator("body")).toHaveAttribute("data-bgm", "69");
  await p.locator("body").evaluate((el) => el.removeAttribute("data-stopped"));
  await music.uncheck();
  await expect(p.locator("body")).toHaveAttribute("data-stopped", "1");
  await btn(p, "返回主菜单").click();
  await btn(p, "历史模式").click();
  await snap(p, "history");
  await btn(p, "返回主菜单").click();
  await btn(p, "战场训练营").click();
  await snap(p, "training");
  await btn(p, "联机模式").click();
  await snap(p, "duel");
  await btn(p, "返回训练营").click();
  await btn(p, "单机模式").click();
  await snap(p, "scenarios");
  expect(errors).toEqual([]);
});
test("天下图选国、会盟、出兵与战场卷宗回到世界模式", async ({ page: p }) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const b = (name: string) => btn(p, name);
  await p.goto("/");
  await b("战场训练营").click();
  await b("世界模式").click();
  await snap(p, "atlas");
  await b("选择蜀汉").click();
  await b("执掌蜀汉，开创新局").click();
  await b("会盟").click();
  await expect(b("合兵共伐 · 240 金").last()).toBeEnabled();
  await b("合兵共伐 · 240 金").last().click();
  await expect(p.getByText(/蜀汉、孙吴/).first()).toBeVisible();
  await snap(p, "treaty");
  await b("魏 · 长安").click();
  await snap(p, "expedition");
  await b("出兵长安 · 200 金").click();
  await expect(p.locator(".realm-muster")).toContainText("蜀汉");
  await expect(p.getByLabel("敌方国号")).toHaveCount(0);
  await expect(p.getByLabel("我方初始金钱")).toHaveValue("1250");
  await b("完成配置，进入部署").click();
  await b("开始战役").click();
  await b("暂停战役").click();
  await b("存档管理").click();
  await p
    .locator(".save-slots>div")
    .first()
    .getByRole("button", { name: "保存" })
    .click();
  await p.reload();
  await b("战场训练营").click();
  await b("读取存档").click();
  await expect(p.locator(".save-slots")).toContainText("长安攻夺战");
  await b("读取").click();
  await b("返回天下图").first().click();
  await b("不保存返回").click();
  await b("会盟").click();
  await expect(p.getByText(/蜀汉、孙吴/).first()).toBeVisible();
  await b("军略").click();
  await b("返回训练营").click();
  await p.setViewportSize({ width: 1120, height: 720 });
  await b("世界模式").click();
  await p.getByRole("button", { name: /继续蜀汉/ }).click();
  await snap(p, "small");
  expect(errors).toEqual([]);
});

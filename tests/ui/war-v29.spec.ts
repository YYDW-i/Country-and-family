import { test, expect } from "@playwright/test";
test("战前自定义国号与军号，战场总览、手册与标题", async ({ page }) => {
  test.setTimeout(65000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const b = (name: string) => page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await expect(page).toHaveTitle("山河兵略");
  await b("战场训练营").click();
  await b("单机模式").click();
  await b("临川会战").click();
  for (const [label, value] of [
    ["我方国号", "大唐"],
    ["敌方国号", "西凉"],
    ["我方军号", "天策军"],
    ["玄甲军番号", "龙武卫"],
  ])
    await page.getByLabel(label, { exact: true }).fill(value);
  await page.mouse.move(1, 1);
  await page.screenshot({ path: "test-results/V2.9-camp.png" });
  await b("完成配置，进入部署").click();
  await b("开始战役").click();
  await b("暂停战役").click();
  await expect(page.locator(".roster-title")).toContainText("大唐 · 天策军");
  const first = page.locator(".army-card").first();
  for (const t of ["龙武卫", "粮", "天", "组织", "士气"])
    await expect(first).toContainText(t);
  await expect(page.getByText("大唐军", { exact: true })).toBeVisible();
  await expect(page.getByText("西凉军", { exact: true })).toBeVisible();
  await page.locator(".mini-map button").click();
  await expect(page.locator(".toast")).toHaveCount(0, { timeout: 10000 });
  await page.mouse.move(1, 1);
  await page.screenshot({ path: "test-results/V2.9-field.png" });
  await b("战争手册").click();
  await b("胜负、成长与存档").click();
  await expect(
    page.locator(".manual-content strong").filter({ hasText: "先打守军" }),
  ).toBeVisible();
  await page.mouse.move(1, 1);
  await page.waitForTimeout(280);
  await page.screenshot({ path: "test-results/V2.9-manual.png" });
  await page.getByLabel("搜索战争规则").fill("中立关隘");
  await expect(page.locator(".manual-content mark").first()).toHaveText(
    "中立关隘",
  );
  await page.setViewportSize({ width: 1120, height: 700 });
  await expect(b("返回战场")).toBeInViewport();
  await expect(page.locator(".manual-content")).toHaveCSS("font-size", "17px");
  await b("返回战场").click();
  expect(
    await first.evaluate((e) => e.scrollWidth - e.clientWidth),
  ).toBeLessThan(2);
  expect(errors).toEqual([]);
});
test("开启战鼓、试听与音量持久化，实际音频输出和静音", async ({ page }) => {
  await page.addInitScript(() => {
    const base = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (
      this: AudioNode,
      to: AudioNode,
      ...args: number[]
    ) {
      if (to instanceof AudioDestinationNode) {
        const tap = this.context.createAnalyser();
        const wave = new Float32Array(tap.fftSize);
        base.call(tap, to as never);
        setInterval(() => {
          tap.getFloatTimeDomainData(wave);
          document.body.dataset.peak = String(Math.max(...wave));
        }, 25);
        return base.call(this, tap as never);
      }
      return Reflect.apply(base, this, [to, ...args]);
    } as typeof AudioNode.prototype.connect;
  });
  await page.goto("/");
  const b = (name: string) => page.getByRole("button", { name, exact: true });
  await b("设置").click();
  const toggle = page.getByRole("checkbox", { name: "开启军令鼓音" });
  const peak = () =>
    page.evaluate(() => Number(document.body.dataset.peak ?? 0));
  await toggle.check();
  await expect.poll(peak, { intervals: [50] }).toBeGreaterThan(0.2);
  await page.getByRole("slider", { name: "鼓声音量" }).press("ArrowLeft");
  await page.reload();
  await b("设置").click();
  await expect(toggle).toBeChecked();
  await expect(page.getByRole("slider", { name: "鼓声音量" })).toHaveValue(
    "74",
  );
  await b("试听战鼓").click();
  await expect.poll(peak, { intervals: [50] }).toBeGreaterThan(0.2);
  await toggle.uncheck();
  await expect.poll(peak).toBe(0);
  await expect(b("试听战鼓")).toBeDisabled();
});

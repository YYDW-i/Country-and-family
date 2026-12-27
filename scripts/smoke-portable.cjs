const { chromium } = require("playwright");
const { spawn, execFile } = require("node:child_process");
const { promisify } = require("node:util");
const net = require("node:net");
const path = require("node:path");
const fs = require("node:fs");

// Observe the actual Windows launcher, before Chromium is available.
async function progressSamples(pid) {
  const { stdout } = await promisify(execFile)(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      `$p = Get-Process -Id ${pid}
     $until = [DateTime]::UtcNow.AddSeconds(30)
     while (!$p.HasExited -and [DateTime]::UtcNow -lt $until) {
       $p.Refresh()
       if ($p.MainWindowTitle -match '(\\d+)%') {
         $matches[1]
         if ($matches[1] -eq '100') { break }
       }
       Start-Sleep -Milliseconds 40
     }`,
    ],
    { windowsHide: true },
  );
  return stdout.trim().split(/\s+/).filter(Boolean).map(Number);
}

(async () => {
  const root = path.resolve(__dirname, "..");
  const version = require("../package.json").version;
  const server = net.createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  const child = spawn(
    path.join(root, `test-results/Shanhe-Binglue-${version}-Automation.exe`),
    [
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${path.join(root, `test-results/portable-profile-${process.pid}`)}`,
    ],
    { cwd: root, stdio: "ignore", windowsHide: true },
  );
  let browser;
  const samples = progressSamples(child.pid).catch(() => []);
  try {
    // The portable launcher first unpacks Electron and the offline artwork.
    const deadline = Date.now() + 120000;
    while (Date.now() < deadline) {
      if (child.exitCode !== null)
        throw new Error("便携版启动前已退出，退出码 " + child.exitCode);
      try {
        browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, {
          timeout: 1000,
        });
        break;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }
    if (!browser) throw new Error("便携版未开放测试调试端口");
    const context = browser.contexts()[0];
    const page = context.pages()[0] ?? (await context.waitForEvent("page"));
    const errors = [];
    await require("./smoke-login.cjs")(page);
    page.on("pageerror", (e) => errors.push(e.message));
    await page
      .getByRole("heading", { name: "山河兵略", exact: true })
      .waitFor();
    await page
      .locator(".frame-footer")
      .filter({ hasText: "V" + version })
      .waitFor();
    const progress = await samples;
    if (
      !progress.some((n) => n > 0 && n < 100) ||
      progress.at(-1) !== 100 ||
      progress.some((n, i) => i > 0 && n < progress[i - 1])
    )
      throw new Error("启动进度异常 " + JSON.stringify(progress));
    console.log("启动进度", [...new Set(progress)].join(" → "));
    if (await page.locator("canvas").count())
      throw new Error("便携版主菜单残留画布");
    if ((await page.title()) !== "山河兵略") throw new Error("便携版标题错误");
    const verifyBattlefields = process.argv.includes("--battlefields");
    if (verifyBattlefields) {
      const button = (name) => page.getByRole("button", { name, exact: true });
      // Verify the packaged shanhe:// audio assets and automatic scene switch.
      await page.evaluate(() => {
        const start = AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start = function (...args) {
          if (this.loop && this.buffer) {
            document.body.dataset.track = String(
              Math.round(this.buffer.duration),
            );
            this.disconnect(); // Keep the smoke test silent.
          }
          return start.apply(this, args);
        };
      });
      await button("设置").click();
      await page.getByLabel("开启背景音乐").check();
      await page.locator('body[data-track="64"]').waitFor();
      await button("返回主菜单").click();
      await button("战场训练营").click();
      await button("世界模式").click();
      await button("执掌蜀汉，开创新局").click();
      await button("存档管理").click();
      const volume = page.locator(".realm-slots > div").first();
      await volume.getByRole("button", { name: "保存", exact: true }).click();
      await volume.filter({ hasText: "1100 金" }).waitFor();
      await button("关闭存档管理").click();
      await button("会盟").click();
      await button("合兵共伐 · 240 金").last().click();
      await button("魏 · 长安").click();
      await button("出兵长安 · 200 金").click();
      if ((await page.getByLabel("我方初始金钱").inputValue()) !== "1250")
        throw new Error("便携版合兵援金没有进入战场");
      await page.getByLabel("我方收入").fill("20");
      await page.getByLabel("军费用途").selectOption("routed");
      await button("完成配置，进入部署").click();
      await button("开始战役").click();
      await button("暂停战役").click();
      await page.locator('body[data-track="69"]').waitFor();
      await page.locator(".funds").filter({ hasText: "每时 +20" }).waitFor();
      const funds = () =>
        page
          .locator(".funds b")
          .evaluate((el) => Number(el.textContent.replace(/\D/g, "")));
      const before = await funds();
      await button("筑垒").click();
      const battleMap = page.getByRole("application", { name: /战场地图/ });
      const bounds = await battleMap.boundingBox();
      await battleMap.click({
        position: { x: bounds.width * 0.38, y: bounds.height * 0.49 },
      });
      await page.locator(".fort-editor").waitFor({ state: "detached" });
      if (before - (await funds()) !== 120)
        throw new Error("便携版三国筑垒军费异常");
      await button("大本营").click();
      await page
        .locator(".hq-panel")
        .filter({ hasText: "归营溃兵 0 人" })
        .waitFor();
      await page.reload();
      await require("./smoke-login.cjs")(page);
      await button("战场训练营").click();
      await button("世界模式").click();
      await button("存档管理").click();
      await volume.getByRole("button", { name: "读取", exact: true }).click();
      await button("确认读取").click();
      await page.locator(".treasury").filter({ hasText: "1100" }).waitFor();
      console.log("便携版三国筑垒与跨局读取天下图通过");
      await page.reload();
      await require("./smoke-login.cjs")(page);
      await button("设置").click();
      await page.getByLabel("开启背景音乐").uncheck();
      await button("返回主菜单").click();
      console.log("便携版离线配乐切换、会盟援金、每时收入和溃兵规则通过");
      await button("战场训练营").click();
      await button("单机模式").click();
      await page.locator(".new-board").click();
      await page.getByLabel("地图名称").fill("便携演武图");
      await page.getByLabel("选用底图").selectOption("dongan");
      await button("我方分营").click();
      const canvas = page.getByLabel("战场画布");
      const box = await canvas.boundingBox();
      await canvas.click({
        position: { x: box.width * 0.3, y: box.height * 0.5 },
      });
      await button("保存地图").click();
      await button("便携演武图").waitFor();
      await page.reload();
      await require("./smoke-login.cjs")(page);
      console.log(
        "自绘地图重登状态",
        await page.locator(".player-sync").innerText(),
      );
      await button("战场训练营").click();
      await button("单机模式").click();
      console.log("自绘地图数量", await page.locator(".user-board").count());
      await button("便携演武图").click();
      await page
        .locator(".training-camp")
        .filter({ hasText: "便携演武图" })
        .waitFor();
      await page.reload();
      await require("./smoke-login.cjs")(page);
      await button("战场训练营").click();
      await button("读取存档").click();
      await page
        .locator('input[type="file"]')
        .setInputFiles(path.join(root, ".superpowers/v27-ui/siege.json"));
      await button("规划粮道").click();
      await button("断粮").click();
      await button("规划粮道").click();
      await button("恢复供粮").click();
      await button("攻打敌营").click();
      await page
        .getByText(/已锁定攻打/)
        .first()
        .waitFor();
      await button("4×").click();
      await button("继续战役").click();
      await button("战役报告").click();
      await page.locator(".replay").filter({ hasText: "万箭齐发" }).waitFor();
      await page.getByLabel("战役高光画面").waitFor();
      await button("导出视频").waitFor();
      await page.screenshot({
        path: path.join(root, "test-results/V3-单文件复盘.png"),
      });
      await page.reload();
      await require("./smoke-login.cjs")(page);
    }
    await page.getByRole("button", { name: "战场训练营", exact: true }).click();
    await page.getByRole("button", { name: "读取存档", exact: true }).click();
    const file = path.join(root, "test-results/V2.1-桌面导出存档.json");
    if (!fs.existsSync(file))
      throw new Error("请先运行 npm run test:desktop 生成真实导出存档");
    await page.locator('input[type="file"]').setInputFiles(file);
    await page
      .locator(".army-card")
      .filter({ hasText: "桌面演武合军" })
      .waitFor();
    await page.getByRole("button", { name: "存档管理", exact: true }).click();
    await page
      .locator(".save-slots>div")
      .nth(1)
      .getByRole("button", { name: "保存", exact: true })
      .click();
    await page
      .locator(".save-slots>div")
      .nth(1)
      .getByRole("button", { name: "读取", exact: true })
      .click();
    if (
      !(
        await page
          .locator(".army-card")
          .filter({ hasText: "桌面演武合军" })
          .textContent()
      ).includes("5,000")
    )
      throw new Error("便携版读档兵员不符");
    await page.locator(".funds").filter({ hasText: "880 钱" }).waitFor();
    await page.locator(".supply-dock").filter({ hasText: "天" }).waitFor();
    await page.getByRole("button", { name: "大本营", exact: true }).click();
    await page.locator(".hq-panel").filter({ hasText: "每 8 小时" }).waitFor();
    await page
      .locator(".hq-panel")
      .filter({ hasText: "每千人每天 10 钱" })
      .waitFor();
    await page.getByLabel("招募兵种").selectOption("lightCavalry");
    await page.getByLabel("招募人数").fill("1250");
    await page.getByRole("button", { name: /招募 1250 人 · 375 钱/ }).click();
    await page
      .locator(".army-card.selected")
      .filter({ hasText: "轻骑兵" })
      .waitFor();
    await page
      .locator(".army-card.selected")
      .filter({ hasText: "1,250" })
      .waitFor();
    await page.locator(".funds").filter({ hasText: "505 钱" }).waitFor();
    await page.screenshot({
      path: path.join(root, "test-results/V2.1-单文件便携版.png"),
    });
    await page.getByRole("button", { name: "返回主菜单", exact: true }).click();
    await page.getByRole("button", { name: "不保存返回", exact: true }).click();
    await page.getByRole("button", { name: "战场训练营", exact: true }).click();
    await page.getByRole("button", { name: "读取存档", exact: true }).click();
    await page
      .locator('input[type="file"]')
      .setInputFiles(path.join(root, "test-results/V2.1-桌面长征存档.json"));
    await page.locator(".mini-map").filter({ hasText: "384 × 384" }).waitFor();
    await page.locator(".funds").filter({ hasText: "950 钱" }).waitFor();
    await page.getByRole("button", { name: "存档管理", exact: true }).click();
    await page
      .locator(".save-slots>div")
      .first()
      .getByRole("button", { name: "保存", exact: true })
      .click();
    await page
      .locator(".save-slots>div")
      .first()
      .getByRole("button", { name: "读取", exact: true })
      .click();
    await page.locator(".mini-map").filter({ hasText: "384 × 384" }).waitFor();
    await page.screenshot({
      path: path.join(root, "test-results/V2.1-单文件长征.png"),
    });
    if (errors.length) throw new Error(JSON.stringify(errors));
    console.log(
      JSON.stringify({
        portable: "PASS",
        version,
        ...(verifyBattlefields
          ? { mapEditor: "PASS", battleReview: "PASS" }
          : {}),
        rations: "PASS",
        url: page.url(),
        saveLoad: "PASS",
        longMarch: "PASS",
        recruitment: "PASS",
        errors,
      }),
    );
  } finally {
    if (browser) {
      const session = await browser.newBrowserCDPSession();
      await session.send("Browser.close").catch(() => {});
      await browser.close().catch(() => {});
    }
    if (child.exitCode === null && !browser) child.kill();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

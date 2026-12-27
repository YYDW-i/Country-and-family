const { _electron: electron, chromium } = require("playwright");
const { expect } = require("@playwright/test");
const { spawn } = require("node:child_process");
const net = require("node:net");
const path = require("node:path");
const fs = require("node:fs");
(async () => {
  const root = path.resolve(__dirname, ".."),
    portable = process.argv.includes("--portable"),
    version = require("../package.json").version;
  let app, browser, child;
  try {
    let page;
    if (portable) {
      const server = net.createServer();
      await new Promise((r) => server.listen(0, "127.0.0.1", r));
      const port = server.address().port;
      await new Promise((r) => server.close(r));
      child = spawn(
        path.join(root, `test-results/Shanhe-Binglue-${version}-Automation.exe`),
        [
          `--remote-debugging-port=${port}`,
          `--user-data-dir=${path.join(root, `test-results/v22-portable-${process.pid}`)}`,
        ],
        { cwd: root, stdio: "ignore", windowsHide: true },
      );
      for (let i = 0; i < 90; i++) {
        try {
          browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, {
            timeout: 1000,
          });
          break;
        } catch {
          await new Promise((r) => setTimeout(r, 500));
        }
      }
      if (!browser) throw new Error("V2.2便携版调试端口未就绪");
      page = browser.contexts()[0].pages()[0];
    } else {
      app = await electron.launch({
        args: [
          path.join(root, "release/win-unpacked/resources/app.asar"),
          `--user-data-dir=${path.join(root, `test-results/v22-desktop-${process.pid}`)}`,
        ],
        timeout: 60000,
      });
      page = await app.firstWindow();
    }
    const errors = [],
      external = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      if (/^https?:/.test(r.url())) external.push(r.url());
    });
    await page.context().setOffline(true);
    const ids = [
      "ruijin",
      "xiangjiang",
      "zunyi",
      "chishui1",
      "chishui2",
      "chishui3",
      "chishui4",
      "jinsha",
      "dadu",
      "luding",
      "snow",
      "lazikou",
      "wuqi",
    ];
    async function load(file) {
      await page.goto("shanhe://game/index.html");
      await require("./smoke-login.cjs")(page);
      await page
        .getByRole("button", { name: "战场训练营", exact: true })
        .click();
      await page.getByRole("button", { name: "读取存档", exact: true }).click();
      await page
        .locator('input[type="file"]')
        .setInputFiles(path.join(root, file));
      await expect(page.locator("canvas")).toBeVisible();
    }
    for (const id of ids) {
      await load(`.superpowers/v22-ui/${id}.save.json`);
      await expect(page.locator(".compass")).toBeVisible();
      await page.getByRole("button", { name: "定位目标", exact: true }).click();
      await page
        .getByRole("button", { name: "作战简报", exact: true })
        .first()
        .click();
      await expect(page.getByRole("dialog")).toContainText("战场地理资料");
      await page
        .getByRole("button", { name: "返回行军图", exact: false })
        .click();
    }
    await load("tests/fixtures/longmarch-v21.save.json");
    await page
      .getByRole("button", { name: "作战简报", exact: true })
      .first()
      .click();
    await expect(page.getByRole("dialog")).toContainText("保留 V2.1");
    await load(".superpowers/v22-ui/ruijin.save.json");
    await page.locator(".army-card").filter({ hasText: "红一军团" }).click();
    await page.getByRole("button", { name: "合并军团", exact: true }).click();
    await page.getByLabel("合并对象", { exact: true }).selectOption("lm-red3");
    await page.getByRole("button", { name: "下令会合", exact: true }).click();
    await expect(page.locator(".live-status")).toContainText("战局已暂停");
    await page.getByRole("button", { name: "4×", exact: true }).click();
    await page.getByRole("button", { name: "继续战役", exact: true }).click();
    await expect(
      page.locator(".army-card").filter({ hasText: "红三军团" }),
    ).toContainText("休整", { timeout: 20000 });
    await page.getByRole("button", { name: "合并军团", exact: true }).click();
    await page.getByLabel("合并后番号", { exact: true }).fill("长征会合合军");
    await expect(
      page.getByRole("button", { name: "确认合并", exact: true }),
    ).toBeEnabled();
    await page.getByRole("button", { name: "确认合并", exact: true }).click();
    await expect(
      page.locator(".army-card").filter({ hasText: "长征会合合军" }),
    ).toContainText("4,200");
    await page.screenshot({
      path: path.join(
        root,
        `test-results/V2.2-${portable ? "单文件" : "目录版"}-会合合并.png`,
      ),
    });
    if (errors.length || external.length)
      throw new Error(JSON.stringify({ errors, external }));
    const result = {
      version,
      build: portable ? "portable" : "unpacked",
      chapters: 13,
      legacy: "PASS",
      rendezvousMerge: "PASS",
      offline: "PASS",
      errors,
      external,
    };
    fs.writeFileSync(
      path.join(
        root,
        `test-results/V2.2-${portable ? "portable" : "unpacked"}.json`,
      ),
      JSON.stringify(result, null, 2),
    );
    console.log(JSON.stringify(result));
  } finally {
    if (app) await app.close();
    if (browser) {
      const s = await browser.newBrowserCDPSession();
      await s.send("Browser.close").catch(() => {});
      await browser.close().catch(() => {});
    }
    if (child && child.exitCode === null && !browser) child.kill();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

const { chromium } = require("playwright");
const { spawn } = require("node:child_process");
const net = require("node:net");
const path = require("node:path");

(async () => {
  const root = path.resolve(__dirname, ".."),
    version = require("../package.json").version;
  const server = net.createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  const child = spawn(
    path.join(root, `test-results/Shanhe-Binglue-${version}-Automation.exe`),
    [
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${path.join(root, `test-results/career-portable-profile-${process.pid}`)}`,
    ],
    { cwd: root, stdio: "ignore", windowsHide: true },
  );
  let browser;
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
    if (!browser) throw new Error("便携版未启动");
    const context = browser.contexts()[0],
      page = context.pages()[0] ?? (await context.waitForEvent("page")),
      errors = [];
    await require("./smoke-login.cjs")(page);
    page.on("pageerror", (error) => errors.push(error.message));
    await context.setOffline(true);
    await page.getByRole("button", { name: "自由模式", exact: true }).click();
    await require("./play-civil.cjs")(page);
    await page.getByRole("button", { name: "衙门", exact: true }).click();
    await page.locator(".face-row button").first().click();
    await page.getByRole("button", { name: "升堂理事" }).click();
    await page.getByRole("button", { name: "核验账册", exact: true }).click();
    await page.getByLabel("核实差额").fill("8");
    await page.keyboard.press("Control+s");
    await page
      .getByRole("button", { name: "保存到手动槽1", exact: true })
      .click();
    await page.getByRole("status").filter({ hasText: "已保存" }).waitFor();
    await page.reload();
    await require("./smoke-login.cjs")(page);
    await page.getByRole("button", { name: "自由模式", exact: true }).click();
    await page
      .getByRole("button", { name: "读取生涯卷宗", exact: true })
      .click();
    await page
      .getByRole("button", { name: "读取手动槽1", exact: true })
      .click();
    if ((await page.getByLabel("核实差额").inputValue()) !== "8")
      throw new Error("便携卷宗草稿丢失");
    await page.screenshot({
      path: path.join(root, "test-results/F0.2-单文件便携版.png"),
    });
    if (errors.length) throw new Error(JSON.stringify(errors));
    console.log(
      JSON.stringify({
        portableCareer: "PASS",
        offline: "PASS",
        saveLoad: "PASS",
        errors,
      }),
    );
  } finally {
    if (browser) {
      const cdp = await browser.newBrowserCDPSession();
      await cdp.send("Browser.close").catch(() => {});
      await browser.close().catch(() => {});
    }
    if (child.exitCode === null && !browser) child.kill();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

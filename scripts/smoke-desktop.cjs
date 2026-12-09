const { _electron: electron } = require("playwright");
const path = require("node:path");
(async () => {
  const root = path.resolve(__dirname, "..");
  const app = await electron.launch({
    executablePath: path.join(root, "release/win-unpacked/山河兵略.exe"),
    args: [
      "--user-data-dir=" + path.join(root, "test-results/desktop-profile"),
    ],
    timeout: 60000,
  });
  try {
    const page = await app.firstWindow();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.getByRole("button", { name: "战场训练营", exact: true }).click();
    await page.getByRole("button", { name: "开始新训练", exact: true }).click();
    await page.getByRole("button", { name: /第一章.*目标占领/ }).click();
    await page.getByLabel("玄甲军人数", { exact: true }).fill("5000");
    await page.getByLabel("玄甲军训练度", { exact: true }).fill("85");
    await page
      .getByRole("button", { name: "完成配置，进入部署", exact: true })
      .click();
    if (
      !(await page.locator(".army-card").first().textContent()).includes(
        "5,000",
      )
    )
      throw new Error("军营参数未应用");
    await page.getByRole("button", { name: "开始战役", exact: true }).click();
    await page.getByRole("button", { name: "存档管理" }).click();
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
    await page.locator("canvas").waitFor();
    const prefs = await app.evaluate(({ BrowserWindow }) => {
      const p =
        BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences();
      return {
        contextIsolation: p.contextIsolation,
        nodeIntegration: p.nodeIntegration,
        sandbox: p.sandbox,
      };
    });
    const bridge = await page.evaluate(() => ({
      require: typeof window.require,
      save: typeof window.shanheDesktop?.exportSave,
    }));
    await page.screenshot({
      path: path.join(root, "test-results/桌面版预览.png"),
    });
    if (
      errors.length ||
      !prefs.contextIsolation ||
      prefs.nodeIntegration ||
      !prefs.sandbox ||
      bridge.require !== "undefined" ||
      bridge.save !== "function"
    )
      throw new Error(JSON.stringify({ errors, prefs, bridge }));
    console.log(
      JSON.stringify({
        desktop: "PASS",
        url: page.url(),
        prefs,
        bridge,
        errors,
      }),
    );
  } finally {
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

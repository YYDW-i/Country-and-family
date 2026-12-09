const { _electron: electron } = require("playwright");
const path = require("node:path");
const fs = require("node:fs");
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
    await page
      .getByRole("heading", { name: "山河兵略", exact: true })
      .waitFor();
    if (await page.locator("canvas").count())
      throw new Error("主菜单残留战场画布");
    await page.screenshot({
      path: path.join(root, "test-results/V1.3-桌面主菜单.png"),
    });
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
    await page.locator(".army-card").first().click();
    await page.getByRole("button", { name: "分离军团", exact: true }).click();
    await page.getByLabel("后队番号", { exact: true }).fill("桌面演武后队");
    await page.getByRole("button", { name: "确认分离", exact: true }).click();
    if ((await page.locator(".army-card").count()) !== 7)
      throw new Error("桌面分离失败");
    await page
      .locator(".army-card")
      .filter({ hasText: "桌面演武后队" })
      .click({ modifiers: ["Shift"] });
    await page.getByRole("button", { name: "合并军团", exact: true }).click();
    await page.getByLabel("合并后番号", { exact: true }).fill("桌面演武合军");
    await page.getByRole("button", { name: "确认合并", exact: true }).click();
    if (
      (await page.locator(".army-card").count()) !== 6 ||
      !(
        await page
          .locator(".army-card")
          .filter({ hasText: "桌面演武合军" })
          .textContent()
      ).includes("5,000")
    )
      throw new Error("桌面合并兵员不守恒");
    const exportPath = path.join(root, "test-results/V1.3-桌面导出存档.json");
    if (fs.existsSync(exportPath)) fs.unlinkSync(exportPath);
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath });
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [filePath],
      });
    }, exportPath);
    await page.getByRole("button", { name: "存档管理", exact: true }).click();
    await page
      .getByRole("button", { name: "导出存档文件", exact: true })
      .click();
    await page
      .getByRole("status")
      .filter({ hasText: "已导出战役卷宗" })
      .waitFor();
    const envelope = JSON.parse(fs.readFileSync(exportPath, "utf8"));
    if (JSON.parse(envelope.payload).mode !== "training")
      throw new Error("桌面导出缺少训练营模式");
    await page
      .getByRole("button", { name: "读取磁盘存档", exact: true })
      .click();
    await page
      .locator(".army-card")
      .filter({ hasText: "桌面演武合军" })
      .waitFor();
    await page.getByRole("button", { name: "返回主菜单", exact: true }).click();
    await page.getByRole("button", { name: "保存后返回", exact: true }).click();
    await page
      .locator(".save-slots>div")
      .nth(2)
      .getByRole("button", { name: "保存", exact: true })
      .click();
    await page
      .getByRole("heading", { name: "山河兵略", exact: true })
      .waitFor();
    if (await page.locator("canvas").count())
      throw new Error("桌面退出未卸载画布");
    await page.getByRole("button", { name: "战场训练营", exact: true }).click();
    await page.getByRole("button", { name: "读取存档", exact: true }).click();
    await page
      .locator(".save-slots>div")
      .nth(2)
      .getByRole("button", { name: "读取", exact: true })
      .click();
    await page
      .locator(".army-card")
      .filter({ hasText: "桌面演武合军" })
      .waitFor();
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
        fileIO: "PASS",
        reorganization: "PASS",
      }),
    );
  } finally {
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

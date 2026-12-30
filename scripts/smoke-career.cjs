const { _electron: electron } = require("playwright");
const path = require("node:path");
const fs = require("node:fs");

(async () => {
  const root = path.resolve(__dirname, "..");
  const app = await electron.launch({
    args: [
      path.join(root, "release/win-unpacked/resources/app.asar"),
      "--user-data-dir=" +
        path.join(root, `test-results/career-desktop-profile-${process.pid}`),
    ],
    timeout: 60000,
  });
  try {
    const page = await app.firstWindow(),
      errors = [],
      external = [];
    await require("./smoke-login.cjs")(page);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (request) => {
      if (/^https?:/.test(request.url())) external.push(request.url());
    });
    await page.context().setOffline(true);
    await page.getByRole("button", { name: "自由模式", exact: true }).click();
    await page.getByLabel("姓名", { exact: true }).fill("离线验收");
    await require("./play-civil.cjs")(page);
    await page.locator(".career-stage").evaluate(async (node) => {
      const background = new Image();
      background.src = getComputedStyle(node).backgroundImage.slice(5, -2);
      await background.decode();
      await Promise.all(
        [...node.querySelectorAll("img")].map((img) => img.decode()),
      );
    });
    await page.getByRole("button", { name: "衙门", exact: true }).click();
    await page.locator(".face-row button").first().click();
    await page.getByRole("button", { name: "升堂理事" }).click();
    await page.screenshot({
      path: path.join(root, "test-results/F0.2-Windows离线县署.png"),
    });
    await page.getByRole("button", { name: "核验账册", exact: true }).click();
    await page.getByLabel("核实差额").fill("12");
    await page.keyboard.press("Control+s");
    await page
      .getByRole("button", { name: "保存到手动槽1", exact: true })
      .click();
    await page.getByRole("status").filter({ hasText: "已保存" }).waitFor();
    const exportPath = path.join(root, "test-results/F0.2-桌面自由卷宗.json");
    await app.evaluate(({ session }, filePath) => {
      session.defaultSession.on("will-download", (_event, item) =>
        item.setSavePath(filePath),
      );
    }, exportPath);
    await page
      .getByRole("button", { name: "导出自由模式存档", exact: true })
      .click();
    for (let i = 0; i < 50 && !fs.existsSync(exportPath); i++)
      await new Promise((r) => setTimeout(r, 100));
    if (!fs.existsSync(exportPath)) throw new Error("自由卷宗未导出");
    const exported = JSON.parse(fs.readFileSync(exportPath, "utf8"));
    if (
      exported.mode !== "free" ||
      JSON.parse(exported.payload).ui.draft.answer !== "12"
    )
      throw new Error("导出丢失模式或草稿");
    await page.reload();
    await require("./smoke-login.cjs")(page);
    await page.getByRole("button", { name: "自由模式", exact: true }).click();
    await page
      .getByRole("button", { name: "读取生涯卷宗", exact: true })
      .click();
    await page
      .getByRole("button", { name: "读取手动槽1", exact: true })
      .click();
    if ((await page.getByLabel("核实差额").inputValue()) !== "12")
      throw new Error("桌面草稿未恢复");
    if (
      (await page.evaluate(() =>
        localStorage.getItem("shanhe-save-slots-v1"),
      )) !== null
    )
      throw new Error("自由模式写入了训练营目录");
    const security = await app.evaluate(({ BrowserWindow }) => {
      const prefs =
        BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences();
      return {
        contextIsolation: prefs.contextIsolation,
        sandbox: prefs.sandbox,
        nodeIntegration: prefs.nodeIntegration,
      };
    });
    if (
      errors.length ||
      external.length ||
      !security.contextIsolation ||
      !security.sandbox ||
      security.nodeIntegration
    )
      throw new Error(JSON.stringify({ errors, external, security }));
    console.log(
      JSON.stringify({
        careerDesktop: "PASS",
        offlineAssets: "PASS",
        draftRestore: "PASS",
        export: "PASS",
        modeIsolation: "PASS",
        errors,
        external,
        security,
      }),
    );
  } finally {
    await app.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

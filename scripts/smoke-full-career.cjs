const { _electron: electron } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");

(async () => {
  const root = path.resolve(__dirname, "..");
  const app = await electron.launch({
    args: [
      path.join(root, "release/win-unpacked/resources/app.asar"),
      `--user-data-dir=${path.join(root, `test-results/full-desktop-${process.pid}`)}`,
    ],
    timeout: 60000,
  });
  try {
    const page = await app.firstWindow(),
      errors = [],
      external = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      if (/^https?:/.test(r.url())) external.push(r.url());
    });
    page.on("dialog", (d) => d.accept());
    await page.context().setOffline(true);
    async function load(name) {
      await page.reload();
      await require("./smoke-login.cjs")(page);
      await page.getByRole("button", { name: "自由模式", exact: true }).click();
      await page
        .getByRole("button", { name: "读取生涯卷宗", exact: true })
        .click();
      await page.getByLabel("导入自由模式存档").setInputFiles({
        name: `${name}.json`,
        mimeType: "application/json",
        buffer: fs.readFileSync(
          path.join(root, `.superpowers/free-full/ui/${name}.save.json`),
        ),
      });
    }
    for (const kind of [
      "priority",
      "evidence",
      "patrol",
      "engineering",
      "grain",
      "evaluation",
      "policy",
      "coordination",
      "council",
    ]) {
      await load(`docket-${kind}`);
      await page.getByRole("dialog").waitFor();
      await page
        .getByRole("button", { name: "关闭工作窗", exact: true })
        .click();
    }
    for (const kind of [
      "ledger",
      "water",
      "warehouse",
      "documents",
      "lantern",
      "pairs",
    ]) {
      await load(`game-${kind}`);
      await page.getByRole("dialog").waitFor();
      if (kind === "ledger") await page.getByRole("checkbox").first().check();
      if (kind === "lantern" || kind === "pairs")
        await page.locator(".festival-board button").first().click();
      await page.keyboard.press("Control+s");
      await page
        .getByRole("button", { name: "保存到手动槽1", exact: true })
        .click();
      await page
        .locator(".career-toast")
        .filter({ hasText: "已保存" })
        .waitFor();
      await page.reload();
      await require("./smoke-login.cjs")(page);
      await page.getByRole("button", { name: "自由模式", exact: true }).click();
      await page
        .getByRole("button", { name: "读取生涯卷宗", exact: true })
        .click();
      await page
        .getByRole("button", { name: "读取手动槽1", exact: true })
        .click();
      await page.getByRole("dialog").waitFor();
      if (
        kind === "ledger" &&
        !(await page.getByRole("checkbox").first().isChecked())
      )
        throw new Error("小游戏棋盘未恢复");
      if (kind === "lantern" || kind === "pairs") {
        await page.locator(".festival-board button").first().waitFor();
        await page
          .getByRole("dialog")
          .getByText(/步数 1\/100/)
          .waitFor();
      }
    }
    await load("battle");
    await page.locator("canvas").waitFor();
    await page.getByRole("button", { name: "开始战役", exact: true }).click();
    await page.waitForFunction(
      () => !document.body.innerText.includes("0/1800刻"),
    );
    await page.getByRole("button", { name: "暂停战役", exact: true }).click();
    await page.keyboard.press("Control+s");
    await page
      .getByRole("button", { name: "保存到手动槽2", exact: true })
      .click();
    await page.locator(".career-toast").filter({ hasText: "已保存" }).waitFor();
    await page.reload();
    await require("./smoke-login.cjs")(page);
    await page.getByRole("button", { name: "自由模式", exact: true }).click();
    await page
      .getByRole("button", { name: "读取生涯卷宗", exact: true })
      .click();
    await page
      .getByRole("button", { name: "读取手动槽2", exact: true })
      .click();
    await page.getByRole("button", { name: "继续战役", exact: true }).waitFor();
    if (
      (await page
        .getByRole("button", { name: "开始战役", exact: true })
        .count()) !== 0
    )
      throw new Error("战役回退至部署");
    if (
      (await page.evaluate(() =>
        localStorage.getItem("shanhe-save-slots-v1"),
      )) !== null
    )
      throw new Error("写入训练目录");
    await page.screenshot({
      path: path.join(root, "test-results/V2-Windows军役断点.png"),
    });
    if (errors.length || external.length)
      throw new Error(JSON.stringify({ errors, external }));
    console.log(
      JSON.stringify({
        fullCareerDesktop: "PASS",
        dockets: 9,
        minigames: 6,
        battleCheckpoint: "PASS",
        offline: "PASS",
        trainingIsolation: "PASS",
        errors,
        external,
      }),
    );
  } finally {
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

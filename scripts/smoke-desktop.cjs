const { _electron: electron } = require("playwright");
const path = require("node:path");
const fs = require("node:fs");
(async () => {
  const root = path.resolve(__dirname, "..");
  const app = await electron.launch({
    args: [
      path.join(root, "release/win-unpacked/resources/app.asar"),
      "--user-data-dir=" +
        path.join(root, "test-results/desktop-profile-" + process.pid),
    ],
    timeout: 60000,
  });
  try {
    const page = await app.firstWindow();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.getByRole("form", { name: "账号登录" }).waitFor();
    await page.screenshot({
      path: path.join(root, "test-results/V3.8-登录.png"),
    });
    const blocked = await page.evaluate(async () => {
      try {
        await window.shanheDesktop.importSave();
      } catch (e) {
        return String(e).includes("请先登录");
      }
      return false;
    });
    if (!blocked || (await page.locator(".title-menu nav").count()))
      throw Error("登录前权限检查失败");
    await require("./smoke-login.cjs")(page);
    await page
      .getByRole("heading", { name: "山河兵略", exact: true })
      .waitFor();
    if (await page.locator("canvas").count())
      throw new Error("主菜单残留战场画布");
    await page.screenshot({
      path: path.join(root, "test-results/V2.1-桌面主菜单.png"),
    });
    await page.getByRole("button", { name: "战场训练营", exact: true }).click();
    await page.getByRole("button", { name: "单机模式", exact: true }).click();
    await page.getByLabel("战场规模", { exact: true }).selectOption("128");
    await page.getByRole("button", { name: "临川会战", exact: true }).click();
    if ((await page.title()) !== "山河兵略")
      throw new Error("窗口标题残留战役名");
    await page.getByLabel("我方国号", { exact: true }).fill("大唐");
    await page.getByLabel("我方军号", { exact: true }).fill("天策军");
    await page.getByLabel("玄甲军人数", { exact: true }).fill("5000");
    await page.getByLabel("玄甲军训练度", { exact: true }).fill("85");
    await page.getByLabel("我方初始金钱", { exact: true }).fill("880");
    await page.getByLabel("我方收入", { exact: true }).fill("0");
    await page.getByLabel("敌方收入", { exact: true }).fill("48");
    await page.getByRole("button", { name: "敌方军团", exact: true }).click();
    await page.getByLabel("铁浮屠人数", { exact: true }).fill("3800");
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
    if (
      !(await page.locator(".roster-title").textContent()).includes(
        "大唐 · 天策军",
      )
    )
      throw new Error("存读后国号或军号丢失");
    await page.getByRole("button", { name: "战争手册", exact: true }).click();
    await page.getByRole("button", { name: "溃散与集结", exact: true }).click();
    if (
      !(await page.locator(".manual-content").textContent()).includes(
        "组织恢复到 50",
      )
    )
      throw new Error("桌面战争手册缺少支援规则");
    await page.screenshot({
      path: path.join(root, "test-results/V2.1-桌面战争手册.png"),
    });
    await page.getByRole("button", { name: "返回战场", exact: true }).click();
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
    const exportPath = path.join(root, "test-results/V2.1-桌面导出存档.json");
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
    const training = JSON.parse(envelope.payload);
    if (
      training.training?.victory !== "capture" ||
      training.economy?.accounts.sheng.money !== 880 ||
      training.economy?.accounts.shuo.income !== 48 ||
      training.armies.find((a) => a.name === "铁浮屠")?.initialStrength !== 3800
    )
      throw new Error("桌面存档未保留胜利方式、军费或敌军配置");
    if (
      JSON.parse(envelope.payload).armies.find((a) => a.name === "桌面演武合军")
        .formationStrength !== 5000
    )
      throw new Error("桌面分合丢失军团初始人数");
    await page
      .getByRole("button", { name: "读取磁盘存档", exact: true })
      .click();
    await page
      .locator(".army-card")
      .filter({ hasText: "桌面演武合军" })
      .waitFor();
    const rallyWorld = JSON.parse(envelope.payload);
    rallyWorld.schemaVersion = 0;
    const routed = rallyWorld.armies.find((a) => a.name === "桌面演武合军"),
      supporter = rallyWorld.armies.find(
        (a) => a.factionId === "sheng" && a.id !== routed.id,
      );
    routed.status = "routed";
    routed.morale = 0;
    routed.organization = 0;
    routed.orders = [];
    routed.rallyBlockedSupportIds = [];
    supporter.position = { x: routed.position.x + 4, y: routed.position.y };
    const rallyPath = path.join(root, "test-results/V2.1-桌面支援演练.json");
    fs.writeFileSync(rallyPath, JSON.stringify(rallyWorld));
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [filePath],
      });
    }, rallyPath);
    await page.getByRole("button", { name: "存档管理", exact: true }).click();
    await page
      .getByRole("button", { name: "读取磁盘存档", exact: true })
      .click();
    await page.getByRole("button", { name: "继续战役", exact: true }).click();
    await page.locator(".event-list").filter({ hasText: "支援" }).waitFor();
    await page.keyboard.press("Space");
    if (
      (
        await page
          .locator(".army-card")
          .filter({ hasText: "桌面演武合军" })
          .textContent()
      ).includes("溃散")
    )
      throw new Error("桌面友军支援未恢复指挥");
    const ambushWorld = JSON.parse(envelope.payload);
    ambushWorld.schemaVersion = 0;
    const scout = ambushWorld.armies.find((a) => a.name === "桌面演武合军"),
      enemy = ambushWorld.armies.find((a) => a.factionId === "shuo");
    ambushWorld.armies = [scout, enemy];
    scout.orders = [];
    scout.status = "idle";
    delete scout.ambush;
    scout.position = { x: 32, y: 60 };
    // An explicit westbound patrol makes this an ambush test independent of
    // which objective the AI would otherwise choose for its only unit.
    const target = { x: 26, y: 60 };
    enemy.orders = [
      {
        id: "patrol",
        kind: "move",
        target,
        destination: target,
        issuedAt: ambushWorld.tick,
        state: "active",
        path: Array.from({ length: 16 }, (_, i) => ({ x: 41 - i, y: 60 })),
      },
    ];
    enemy.ai = {
      role: "main",
      decisionAt: ambushWorld.tick + 600,
      splitUsed: false,
      recovering: false,
      ambushUntil: 0,
    };
    enemy.status = "marching";
    enemy.position = { x: 42, y: 60 };
    // Place a forest pocket on the route.
    ambushWorld.map.cells.fill("plain");
    for (let y = 57; y <= 63; y++)
      for (let x = 29; x <= 34; x++)
        ambushWorld.map.cells[y * 128 + x] = "forest";
    const ambushPath = path.join(root, "test-results/V2.1-桌面伏击演练.json");
    fs.writeFileSync(ambushPath, JSON.stringify(ambushWorld));
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [filePath],
      });
    }, ambushPath);
    await page.getByRole("button", { name: "存档管理", exact: true }).click();
    await page
      .getByRole("button", { name: "读取磁盘存档", exact: true })
      .click();
    await page.getByRole("button", { name: "埋伏", exact: true }).click();
    await page.getByRole("button", { name: "4×", exact: true }).click();
    await page.getByRole("button", { name: "继续战役", exact: true }).click();
    await page.locator(".ambush-readout").filter({ hasText: "潜伏" }).waitFor();
    await page.getByRole("button", { name: "伏击", exact: true }).click();
    await page
      .getByRole("button", { name: `攻击 ${enemy.name}`, exact: true })
      .click();
    await page
      .locator(".ambush-readout")
      .filter({ hasText: "突袭×1.30" })
      .waitFor();
    await page.keyboard.press("Space");
    await page.screenshot({
      path: path.join(root, "test-results/V2.1-桌面主动伏击.png"),
    });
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
    await page.getByRole("button", { name: "返回主菜单", exact: true }).click();
    await page.getByRole("button", { name: "不保存返回", exact: true }).click();
    await page.getByRole("button", { name: "战场训练营", exact: true }).click();
    await page.getByRole("button", { name: "单机模式", exact: true }).click();
    await page
      .getByRole("button", { name: "红军长征 · 大地图历史战役", exact: true })
      .click();
    await page.screenshot({
      path: path.join(root, "test-results/V2.1-桌面长征路线.png"),
    });
    await page.getByLabel("我方初始金钱", { exact: true }).fill("950");
    await page.getByRole("button", { name: "从瑞金启程", exact: true }).click();
    await page.locator(".mini-map").filter({ hasText: "384 × 384" }).waitFor();
    await page
      .getByRole("button", { name: "作战简报", exact: true })
      .first()
      .click();
    if (
      !(await page.getByRole("dialog").textContent()).includes(
        "不是逐军团史实人数",
      )
    )
      throw new Error("长征简报未加载");
    await page
      .getByRole("button", { name: "返回行军图", exact: false })
      .click();
    const marchPath = path.join(root, "test-results/V2.1-桌面长征存档.json");
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath });
    }, marchPath);
    await page.getByRole("button", { name: "存档管理", exact: true }).click();
    await page
      .getByRole("button", { name: "导出存档文件", exact: true })
      .click();
    await page
      .getByRole("status")
      .filter({ hasText: "已导出战役卷宗" })
      .waitFor();
    const marchData = JSON.parse(
      JSON.parse(fs.readFileSync(marchPath, "utf8")).payload,
    );
    if (
      marchData.map.size !== 384 ||
      marchData.economy?.accounts.sheng.money !== 950 ||
      marchData.longMarch.stage !== 0 ||
      !marchData.map.cellRuns.length
    )
      throw new Error("长征真实导出数据不符");
    await page
      .locator(".save-slots>div")
      .first()
      .getByRole("button", { name: "保存", exact: true })
      .click();
    await page.getByRole("button", { name: "确认覆盖", exact: true }).click();
    await page
      .locator(".save-slots>div")
      .first()
      .getByRole("button", { name: "读取", exact: true })
      .click();
    await page.locator(".mini-map").filter({ hasText: "384 × 384" }).waitFor();
    await page.screenshot({
      path: path.join(root, "test-results/V2.1-桌面长征大地图.png"),
    });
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
    const button = (name) => page.getByRole("button", { name, exact: true });
    await button("返回主菜单").click();
    // A deployed army hasn't entered the battle phase and exits directly.
    await page.locator(".player-badge").waitFor();
    await page.locator(".player-sync").filter({ hasText: "已同步" }).waitFor();
    await page.locator(".player-badge").click();
    await button("云存档").click();
    await page
      .locator(".player-cloud")
      .filter({ hasText: /第 [1-9]/ })
      .waitFor();
    await button("关闭个人中心").click();
    await button("退出登录").click();
    await page.getByRole("form", { name: "账号登录" }).waitFor();
    await require("./smoke-login.cjs")(page);
    await button("战场训练营").click();
    await button("读取存档").click();
    await page
      .locator(".save-slots>div")
      .first()
      .getByRole("button", { name: "读取", exact: true })
      .click();
    await page.locator(".mini-map").filter({ hasText: "384 × 384" }).waitFor();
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
        rally: "PASS",
        handbook: "PASS",
        ambush: "PASS",
        longMarch: "PASS",
        cloudRelogin: "PASS",
      }),
    );
  } finally {
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

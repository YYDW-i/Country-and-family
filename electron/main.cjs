const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  protocol,
  net,
  shell,
  session,
  Menu,
} = require("electron");
const path = require("node:path");
const fs = require("node:fs/promises");
const { pathToFileURL } = require("node:url");
const {
  entry,
  assetPath,
  historicalLink,
  savePath,
  validateExport,
  maxBytes,
} = require("./policy.cjs");

protocol.registerSchemesAsPrivileged([
  {
    scheme: "shanhe",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);

app.whenReady().then(async () => {
  const { createAccountClient } = await import("./cloud.mjs");
  let account = createAccountClient();
  let unlocked = false,
    generation = 0;
  const dist = path.resolve(__dirname, "../dist");
  protocol.handle("shanhe", async (request) => {
    const asset = request.method === "GET" && assetPath(request.url, unlocked);
    if (!asset) return new Response("Not found", { status: 404 });
    try {
      return await net.fetch(pathToFileURL(path.join(dist, asset)).href);
    } catch {
      return new Response("Not found", { status: 404 });
    }
  });

  Menu.setApplicationMenu(null);
  session.defaultSession.setPermissionCheckHandler(() => false);
  session.defaultSession.setPermissionRequestHandler(
    (_contents, _permission, callback) => callback(false),
  );
  const window = new BrowserWindow({
    show: false,
    width: 1500,
    height: 980,
    minWidth: 1120,
    minHeight: 760,
    backgroundColor: "#ecdac0",
    title: "山河兵略",
    icon: path.join(__dirname, "icon.png"),
    webPreferences: {
      backgroundThrottling: false,
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: !app.isPackaged,
      webSecurity: true,
      webviewTag: false,
      spellcheck: false,
    },
  });
  const contents = window.webContents;
  contents.setWindowOpenHandler(({ url }) => {
    const source = unlocked && historicalLink(url);
    if (source) void shell.openExternal(source).catch(() => {});
    return { action: "deny" };
  });
  contents.on("will-frame-navigate", (event) => event.preventDefault());
  contents.on("will-redirect", (event) => event.preventDefault());
  contents.on("did-start-navigation", (event) => {
    if (event.isMainFrame && !event.isSameDocument) {
      generation++;
      account = createAccountClient();
      unlocked = false;
    }
  });
  function trusted(event) {
    const frame = event.senderFrame;
    if (
      contents.isDestroyed() ||
      event.sender !== contents ||
      !frame ||
      frame !== contents.mainFrame ||
      frame.url !== entry
    )
      throw Error("无效调用来源");
  }
  ipcMain.handle("player-account", async (event, action, fields) => {
    trusted(event);
    const attempt = generation;
    const signIn = action === "login" || action === "register";
    if (signIn === unlocked) return { error: "invalid" };
    if (action === "logout") {
      unlocked = false;
      // Renderer-initiated navigation is denied. Only the main process may
      // reload the trusted login page. Revocation can finish after the reload.
      void account("logout");
      setImmediate(() => {
        if (generation === attempt && !contents.isDestroyed())
          contents.reload();
      });
      return { ok: true };
    }
    const result = await account(action, fields);
    if (attempt !== generation || contents.isDestroyed())
      return { error: "expired" };
    trusted(event);
    if (signIn && result.player) unlocked = true;
    return result;
  });

  // Closing immediately after a save should also flush the debounce queue.
  // If the service cannot be reached, the journal survives the next startup.
  let closing,
    readyToClose = false;
  function finishClose() {
    clearTimeout(closing);
    readyToClose = true;
    if (!window.isDestroyed()) window.close();
  }
  window.on("close", (event) => {
    if (
      readyToClose ||
      !unlocked ||
      contents.isDestroyed() ||
      contents.isCrashed()
    )
      return;
    event.preventDefault();
    if (closing) return;
    closing = setTimeout(finishClose, 8000);
    contents.send("flush-progress");
  });
  ipcMain.on("progress-flushed", (event, safe) => {
    trusted(event);
    if (!closing) return;
    clearTimeout(closing);
    if (
      !safe &&
      dialog.showMessageBoxSync(window, {
        type: "warning",
        title: "进度未能保存",
        message: "本机与云端都未能保存最新进度。仍要退出吗？",
        buttons: ["返回游戏", "仍要退出"],
        defaultId: 0,
        cancelId: 0,
      }) === 0
    ) {
      closing = undefined;
      return;
    }
    finishClose();
  });
  let dialogOpen = false;
  function fileAction(channel, action) {
    ipcMain.handle(channel, async (event, data) => {
      const check = () => {
        trusted(event);
        if (!unlocked) throw Error("请先登录");
      };
      check();
      if (dialogOpen) throw Error("请先关闭当前存档窗口");
      dialogOpen = true;
      try {
        return await action(data, check);
      } finally {
        dialogOpen = false;
      }
    });
  }
  const filters = [{ name: "山河兵略存档", extensions: ["json"] }];
  fileAction("save-export", async (data, check) => {
    validateExport(data);
    const { canceled, filePath } = await dialog.showSaveDialog(window, {
      title: "保存战役卷宗",
      defaultPath: "山河兵略存档.json",
      filters,
    });
    if (canceled) return false;
    check();
    await fs.writeFile(savePath(filePath), data, "utf8");
    return true;
  });
  fileAction("save-import", async (_, check) => {
    const { canceled, filePaths } = await dialog.showOpenDialog(window, {
      title: "读取战役卷宗",
      properties: ["openFile"],
      filters,
    });
    if (canceled) return null;
    check();
    const file = await fs.open(savePath(filePaths[0]), "r");
    try {
      const stats = await file.stat();
      if (!stats.isFile() || stats.size > maxBytes) throw Error("存档大小无效");
      const data = Buffer.alloc(stats.size);
      const { bytesRead } = await file.read(data);
      if (bytesRead !== stats.size) throw Error("存档读取不完整");
      return data.toString("utf8");
    } finally {
      await file.close();
    }
  });
  window.once("ready-to-show", () => window.show());
  await window.loadURL(entry);
});
app.on("window-all-closed", () => app.quit());

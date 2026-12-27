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
const { publicKey } = require("./issuer.json");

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

// This is only a high-water mark, never an offline login or a credential.
async function acceptRevision(revision) {
  const file = path.join(app.getPath("userData"), "access-revision");
  let previous = 0;
  try {
    previous = Number(await fs.readFile(file, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  if (!Number.isSafeInteger(previous) || revision < previous) return false;
  if (revision > previous) await fs.writeFile(file, String(revision), "utf8");
  return true;
}

app.whenReady().then(async () => {
  const { createLogin } = await import("./access.mjs");
  const login = createLogin(publicKey, fetch, acceptRevision);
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
  ipcMain.handle("account-login", async (event, name, password) => {
    trusted(event);
    const attempt = generation;
    const result = await login(name, password);
    if (attempt !== generation || contents.isDestroyed()) return "invalid";
    trusted(event);
    unlocked = result === "ok";
    return result;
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

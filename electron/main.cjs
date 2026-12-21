const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  protocol,
  net,
  shell,
} = require("electron");
const path = require("node:path");
const fs = require("node:fs/promises");
const { pathToFileURL } = require("node:url");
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
let window;
app.whenReady().then(() => {
  const dist = path.resolve(__dirname, "../dist");
  protocol.handle("shanhe", (request) => {
    const url = new URL(request.url);
    const file = path.resolve(dist, "." + decodeURIComponent(url.pathname));
    if (url.host !== "game" || !file.startsWith(dist + path.sep))
      return new Response("Not found", { status: 404 });
    return net.fetch(pathToFileURL(file).href);
  });
  window = new BrowserWindow({
    show: false,
    width: 1500,
    height: 980,
    minWidth: 1120,
    minHeight: 760,
    backgroundColor: "#ecdac0",
    title: "山河兵略",
    icon: path.join(__dirname, "icon.png"),
    autoHideMenuBar: true,
    webPreferences: {
      backgroundThrottling: false,
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    const allowed = new Set([
      "www.81.mil.cn",
      "www.mod.gov.cn",
      "www.12371.cn",
      "dangshi.people.com.cn",
      "cpc.people.com.cn",
      "www.sdcs1935.com",
      "www3.xinhuanet.com",
      "www.dswxyjy.org.cn",
      "wcm1.cnr.cn",
    ]);
    try {
      const source = new URL(url);
      if (source.protocol === "https:" && allowed.has(source.hostname))
        void shell.openExternal(source.href);
    } catch {}
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith("shanhe://game/")) event.preventDefault();
  });
  window.once("ready-to-show", () => window.show());
  window.loadURL("shanhe://game/index.html");
  const trusted = (event) => {
    if (
      event.sender !== window.webContents ||
      !event.senderFrame.url.startsWith("shanhe://game/")
    )
      throw new Error("无效调用来源");
  };
  ipcMain.handle("save-export", async (event, data) => {
    trusted(event);
    if (typeof data !== "string" || Buffer.byteLength(data) > 8000000)
      throw new Error("存档大小无效");
    const { canceled, filePath } = await dialog.showSaveDialog(window, {
      title: "保存战役卷宗",
      defaultPath: "山河兵略存档.json",
      filters: [{ name: "山河兵略存档", extensions: ["json"] }],
    });
    if (canceled) return false;
    await fs.writeFile(filePath, data, "utf8");
    return true;
  });
  ipcMain.handle("save-import", async (event) => {
    trusted(event);
    const { canceled, filePaths } = await dialog.showOpenDialog(window, {
      title: "读取战役卷宗",
      properties: ["openFile"],
      filters: [{ name: "山河兵略存档", extensions: ["json"] }],
    });
    if (canceled) return null;
    const stats = await fs.stat(filePaths[0]);
    if (stats.size > 8000000) throw new Error("存档过大");
    return fs.readFile(filePaths[0], "utf8");
  });
});
app.on("window-all-closed", () => app.quit());

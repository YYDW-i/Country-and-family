const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("shanheDesktop", {
  beforeClose: (flush) => {
    ipcRenderer.on("flush-progress", async () => {
      let safe = false;
      try {
        safe = await flush();
      } finally {
        ipcRenderer.send("progress-flushed", safe === true);
      }
    });
  },
  account: (action, fields) =>
    ipcRenderer.invoke("player-account", action, fields),
  exportSave: (data) => ipcRenderer.invoke("save-export", data),
  importSave: () => ipcRenderer.invoke("save-import"),
});

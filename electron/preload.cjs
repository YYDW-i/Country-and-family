const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("shanheDesktop", {
  exportSave: (data) => ipcRenderer.invoke("save-export", data),
  importSave: () => ipcRenderer.invoke("save-import"),
});

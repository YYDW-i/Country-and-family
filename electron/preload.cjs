const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("shanheDesktop", {
  login: (name, password) => ipcRenderer.invoke("account-login", name, password),
  exportSave: (data) => ipcRenderer.invoke("save-export", data),
  importSave: () => ipcRenderer.invoke("save-import"),
});

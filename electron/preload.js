const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("securityCheckDesktop", {
  getRuntime: () => ipcRenderer.invoke("security-check:get-runtime"),
});

// The only things the page can reach from the desktop app.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("devupDesktop", {
  openExternal: (url) => ipcRenderer.send("open-external", String(url)),
  onAuthCode: (callback) => {
    ipcRenderer.removeAllListeners("auth-code");
    ipcRenderer.on("auth-code", (_event, code) => callback(code));
  },
});

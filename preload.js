// Bridge between the editor page and the desktop shell. The page checks for window.froggyDesktop;
// in a normal browser it isn't there and the page uses its browser fallbacks.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("froggyDesktop", {
  info: () => ipcRenderer.invoke("app:info"),
  saveUge: (o) => ipcRenderer.invoke("uge:save", o),
  linkUge: (link) => ipcRenderer.invoke("uge:link", link),
  getUgeLink: () => ipcRenderer.invoke("uge:getLink"),
  openSong: () => ipcRenderer.invoke("song:open"),
  checkUpdate: () => ipcRenderer.invoke("update:check"),
  downloadUpdate: () => ipcRenderer.invoke("update:download"),
  installUpdate: () => ipcRenderer.invoke("update:install"),
  openReleases: () => ipcRenderer.invoke("update:page"),
  onUpdate: (fn) => ipcRenderer.on("update:status", (_e, s) => fn(s)),
  onMenu: (fn) => ipcRenderer.on("menu", (_e, what) => fn(what)),
});

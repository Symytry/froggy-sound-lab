// Froggy MIDI Sound Lab — desktop shell (Electron).
// The whole editor lives in app/index.html; this file gives it a window, MIDI access,
// native Save/Open dialogs (so a linked .uge stays linked between sessions) and the Update button.
const { app, BrowserWindow, ipcMain, dialog, session, shell, Menu } = require("electron");
const path = require("path");
const fs = require("fs");
const { autoUpdater } = require("electron-updater");

const RELEASES_URL = "https://github.com/Symytry/froggy-sound-lab/releases/latest";
let win = null;

// ---- small settings file in the user's app-data folder
const settingsPath = () => path.join(app.getPath("userData"), "settings.json");
function readSettings() { try { return JSON.parse(fs.readFileSync(settingsPath(), "utf8")); } catch { return {}; } }
function writeSettings(patch) { try { fs.writeFileSync(settingsPath(), JSON.stringify({ ...readSettings(), ...patch }, null, 2)); } catch { /* ignore */ } }

if (!app.requestSingleInstanceLock()) app.quit();
app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

function createWindow() {
  const s = readSettings();
  const b = s.bounds || { width: 1600, height: 1000 };
  win = new BrowserWindow({
    ...b, minWidth: 900, minHeight: 600, backgroundColor: "#0f1309", show: false,
    title: `Froggy MIDI Sound Lab ${app.getVersion()}`,
    icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true },
  });
  if (s.maximized || !s.bounds) win.maximize();
  win.once("ready-to-show", () => win.show());
  const saveBounds = () => { if (!win || win.isDestroyed()) return; writeSettings({ maximized: win.isMaximized(), ...(win.isMaximized() || win.isMinimized() ? {} : { bounds: win.getBounds() }) }); };
  win.on("resize", saveBounds); win.on("move", saveBounds); win.on("close", saveBounds);
  // keep the app's own title (the page sets "Froggy MIDI Sound Lab")
  win.on("page-title-updated", (e) => { e.preventDefault(); });
  // links open in the normal browser, never inside the app
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith("file:")) { e.preventDefault(); shell.openExternal(url); } });
  win.loadFile(path.join(__dirname, "app", "index.html"));
}

app.whenReady().then(() => {
  // MIDI keyboards and clipboard: allowed (the page only runs our own code)
  const allowed = new Set(["midi", "midiSysex", "clipboard-read", "clipboard-sanitized-write", "fileSystem"]);
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(allowed.has(perm)));
  session.defaultSession.setPermissionCheckHandler((_wc, perm) => allowed.has(perm));
  // Menu items ask the page to run its own actions, so they follow the hotkeys you set in Edit ▸ Hotkeys
  // (no accelerators are registered here; the page handles every key).
  const act = (label, what) => ({ label, click: () => { if (win && !win.isDestroyed()) win.webContents.send("menu", what); } });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform === "darwin" ? [{ role: "appMenu" }] : []),
    { label: "File", submenu: [act("New song / effect", "newSong"), act("Open…", "openSong"), { type: "separator" }, act("Save", "saveUge"), act("Save as…", "saveUgeAs"), act("Save project", "saveProject"), { type: "separator" }, { role: process.platform === "darwin" ? "close" : "quit" }] },
    { label: "Edit", submenu: [act("Undo", "undo"), { type: "separator" }, act("Cut", "cut"), act("Copy", "copy"), act("Paste", "paste"), act("Delete", "delete"), act("Select all", "selectAll"), { type: "separator" }, act("Check song / effect", "checkSong"), { type: "separator" }, act("Hotkeys…", "hotkeys")] },
    { label: "View", submenu: [act("Zoom in", "zoomIn"), act("Zoom out", "zoomOut"), act("Reset zoom (one page)", "zoomReset"), act("All pages", "zoomAll"), { type: "separator" }, act("Switch Music / Sound FX", "switchTab"), { type: "separator" }, { role: "reload" }, { role: "toggleDevTools" }, { type: "separator" }, { role: "togglefullscreen" }] },
    { label: "Help", submenu: [act("About & Manual", "about"), act("Hotkeys…", "hotkeys"), { type: "separator" }, { label: "Releases on GitHub", click: () => shell.openExternal(RELEASES_URL) }] },
  ]));
  createWindow();
  setupUpdater();
});
app.on("window-all-closed", () => app.quit());

// ---- app info
const canSelfUpdate = () => app.isPackaged && process.platform === "win32";   // Mac builds aren't code-signed, so they update by download
ipcMain.handle("app:info", () => ({ version: app.getVersion(), platform: process.platform, packaged: app.isPackaged, canSelfUpdate: canSelfUpdate() }));

// ---- .uge files: native dialogs, and the linked file is remembered between sessions
const UGE_FILTER = [{ name: "hUGETracker song (GB Studio music)", extensions: ["uge"] }];
ipcMain.handle("uge:save", async (_e, { bytes, suggestedName, path: target }) => {
  let file = target;
  if (!file) {
    const s = readSettings();
    const dir = s.lastUgeDir && fs.existsSync(s.lastUgeDir) ? s.lastUgeDir : app.getPath("documents");
    const r = await dialog.showSaveDialog(win, { title: "Save song as .uge", defaultPath: path.join(dir, suggestedName || "song.uge"), filters: UGE_FILTER });
    if (r.canceled || !r.filePath) return { canceled: true };
    file = r.filePath;
  }
  fs.writeFileSync(file, Buffer.from(bytes));
  writeSettings({ lastUgeDir: path.dirname(file) });
  return { path: file, name: path.basename(file) };
});
ipcMain.handle("uge:link", (_e, link) => { writeSettings({ ugeLink: link && link.path ? link : null }); });
ipcMain.handle("uge:getLink", () => {
  const l = readSettings().ugeLink;
  return l && l.path && fs.existsSync(l.path) ? l : null;
});
ipcMain.handle("song:open", async () => {
  const s = readSettings();
  const r = await dialog.showOpenDialog(win, {
    title: "Open song", defaultPath: s.lastUgeDir && fs.existsSync(s.lastUgeDir) ? s.lastUgeDir : undefined, properties: ["openFile"],
    filters: [{ name: "Songs (.uge, .json)", extensions: ["uge", "json"] }],
  });
  if (r.canceled || !r.filePaths.length) return { canceled: true };
  const file = r.filePaths[0];
  writeSettings({ lastUgeDir: path.dirname(file) });
  return { path: file, name: path.basename(file), bytes: new Uint8Array(fs.readFileSync(file)) };
});

// ---- .vgm sound effects: same idea (native dialog, linked file remembered), plus opening effect projects (.json)
const VGM_FILTER = [{ name: "VGM sound effect (GB Studio sound)", extensions: ["vgm"] }];
ipcMain.handle("vgm:save", async (_e, { bytes, suggestedName, path: target }) => {
  let file = target;
  if (!file) {
    const s = readSettings();
    const dir = s.lastVgmDir && fs.existsSync(s.lastVgmDir) ? s.lastVgmDir : app.getPath("documents");
    const r = await dialog.showSaveDialog(win, { title: "Save sound effect as .vgm", defaultPath: path.join(dir, suggestedName || "sfx.vgm"), filters: VGM_FILTER });
    if (r.canceled || !r.filePath) return { canceled: true };
    file = r.filePath;
  }
  fs.writeFileSync(file, Buffer.from(bytes));
  writeSettings({ lastVgmDir: path.dirname(file) });
  return { path: file, name: path.basename(file) };
});
ipcMain.handle("vgm:link", (_e, link) => { writeSettings({ vgmLink: link && link.path ? link : null }); });
ipcMain.handle("vgm:getLink", () => {
  const l = readSettings().vgmLink;
  return l && l.path && fs.existsSync(l.path) ? l : null;
});
ipcMain.handle("sfx:open", async () => {
  const s = readSettings();
  const r = await dialog.showOpenDialog(win, {
    title: "Open sound effect", defaultPath: s.lastSfxDir && fs.existsSync(s.lastSfxDir) ? s.lastSfxDir : undefined, properties: ["openFile"],
    filters: [{ name: "Sound effect projects (.json)", extensions: ["json"] }],
  });
  if (r.canceled || !r.filePaths.length) return { canceled: true };
  const file = r.filePaths[0];
  writeSettings({ lastSfxDir: path.dirname(file) });
  return { path: file, name: path.basename(file), bytes: new Uint8Array(fs.readFileSync(file)) };
});

// ---- updates from GitHub Releases
function sendUpdate(status) { if (win && !win.isDestroyed()) win.webContents.send("update:status", status); }
function setupUpdater() {
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on("checking-for-update", () => sendUpdate({ state: "checking" }));
  autoUpdater.on("update-available", (i) => sendUpdate({ state: "available", version: i.version }));
  autoUpdater.on("update-not-available", () => sendUpdate({ state: "current" }));
  autoUpdater.on("download-progress", (p) => sendUpdate({ state: "downloading", percent: Math.round(p.percent) }));
  autoUpdater.on("update-downloaded", (i) => sendUpdate({ state: "ready", version: i.version }));
  autoUpdater.on("error", (err) => sendUpdate({ state: "error", message: String((err && err.message) || err).split("\n")[0] }));
  // check quietly a few seconds after start
  if (app.isPackaged) setTimeout(() => autoUpdater.checkForUpdates().catch(() => {}), 4000);
}
ipcMain.handle("update:check", async () => {
  if (!app.isPackaged) { sendUpdate({ state: "dev" }); return; }
  try { await autoUpdater.checkForUpdates(); } catch (err) { sendUpdate({ state: "error", message: String(err.message || err).split("\n")[0] }); }
});
ipcMain.handle("update:download", async () => {
  if (!canSelfUpdate()) { shell.openExternal(RELEASES_URL); return; }
  try { await autoUpdater.downloadUpdate(); } catch (err) { sendUpdate({ state: "error", message: String(err.message || err).split("\n")[0] }); }
});
ipcMain.handle("update:install", () => { setImmediate(() => autoUpdater.quitAndInstall(false, true)); });
ipcMain.handle("update:page", () => shell.openExternal(RELEASES_URL));

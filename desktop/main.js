// DevUp desktop: the live site in its own window, so every site update reaches the app too.
import { app, BrowserWindow, Menu, ipcMain, shell, session } from "electron";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
// DEVUP_URL is only for running from source against a local dev server
const SITE = (!app.isPackaged && process.env.DEVUP_URL) || "https://devup-site.vercel.app";
const ORIGIN = new URL(SITE).origin;

let win = null;
let pendingCode = null;

const isSite = (url) => {
  try {
    return new URL(url).origin === ORIGIN;
  } catch {
    return false;
  }
};
const openOutside = (url) => {
  if (/^https:\/\//i.test(url)) shell.openExternal(url);
};

// devup://auth?code=... comes back from the browser after Google / GitHub sign-in
function handleLink(link) {
  let url;
  try {
    url = new URL(link);
  } catch {
    return;
  }
  if (url.protocol !== "devup:" || url.hostname !== "auth") return;
  pendingCode = url.searchParams.get("code");
  sendCode();
}

function sendCode() {
  if (!pendingCode || !win || win.webContents.isLoading() || !isSite(win.webContents.getURL())) return;
  win.webContents.send("auth-code", pendingCode);
  pendingCode = null;
}

// zoom (Ctrl + / Ctrl − / Ctrl 0 / Ctrl + wheel), remembered for next time
const zoomFile = () => path.join(app.getPath("userData"), "zoom.json");
const readZoom = () => {
  try {
    return Number(JSON.parse(fs.readFileSync(zoomFile(), "utf8")).level) || 0;
  } catch {
    return 0;
  }
};
let zoom = 0;
function setZoom(level) {
  zoom = Math.min(4, Math.max(-3, level));
  win?.webContents.setZoomLevel(zoom);
  fs.writeFile(zoomFile(), JSON.stringify({ level: zoom }), () => {});
}

const goBack = () => win?.webContents.navigationHistory.goBack();
const goForward = () => win?.webContents.navigationHistory.goForward();

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 380,
    minHeight: 600,
    title: "DevUp",
    icon: path.join(here, "build/icon.png"),
    backgroundColor: "#ffffff",
    webPreferences: {
      preload: path.join(here, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const page = win.webContents;
  // links to other sites open in the normal browser
  page.setWindowOpenHandler(({ url }) => {
    if (url === "about:blank" || url.startsWith("blob:") || isSite(url)) return { action: "allow" };
    openOutside(url);
    return { action: "deny" };
  });
  page.on("will-navigate", (event, url) => {
    if (isSite(url)) return;
    event.preventDefault();
    openOutside(url);
  });
  page.on("did-fail-load", (_e, code, _d, url, isMainFrame) => {
    // -3 is a cancelled load, not a network problem
    if (isMainFrame && code !== -3 && isSite(url)) win.loadFile(path.join(here, "offline.html"), { query: { site: SITE } });
  });
  zoom = readZoom();
  page.on("did-finish-load", () => {
    page.setZoomLevel(zoom);
    sendCode();
  });
  page.on("zoom-changed", (_e, direction) => setZoom(zoom + (direction === "in" ? 0.5 : -0.5)));
  // side buttons of the mouse
  win.on("app-command", (_e, command) => {
    if (command === "browser-backward") goBack();
    if (command === "browser-forward") goForward();
  });
  page.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown") return;
    const ctrl = input.control || input.meta;
    let action = null;
    if (input.key === "F5" || (ctrl && input.key.toLowerCase() === "r")) {
      action = () => (isSite(page.getURL()) ? page.reload() : win.loadURL(SITE + "/dashboard"));
    } else if (input.alt && input.key === "ArrowLeft") action = goBack;
    else if (input.alt && input.key === "ArrowRight") action = goForward;
    // AltGr arrives as Ctrl+Alt and types characters, so it is left alone
    else if (ctrl && !input.alt && (input.key === "+" || input.key === "=")) action = () => setZoom(zoom + 0.5);
    else if (ctrl && !input.alt && input.key === "-") action = () => setZoom(zoom - 0.5);
    else if (ctrl && !input.alt && input.key === "0") action = () => setZoom(0);
    if (action) {
      event.preventDefault();
      action();
    }
  });
  win.on("closed", () => (win = null));
  win.loadURL(SITE + "/dashboard");
}

ipcMain.on("open-external", (event, url) => {
  if (isSite(event.senderFrame?.url)) openOutside(url);
});

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // from source Windows also needs the script path to reopen the app
  if (process.defaultApp) app.setAsDefaultProtocolClient("devup", process.execPath, [path.resolve(process.argv[1])]);
  else app.setAsDefaultProtocolClient("devup");

  app.on("second-instance", (_e, argv) => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
    const link = argv.find((a) => a.startsWith("devup://"));
    if (link) handleLink(link);
  });
  app.on("open-url", (_e, url) => handleLink(url));

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    // only the site itself may ask for the microphone, notifications and so on
    session.defaultSession.setPermissionRequestHandler((_wc, permission, done, details) => {
      done(isSite(details.requestingUrl) || permission === "clipboard-sanitized-write");
    });
    createWindow();
    const link = process.argv.find((a) => a.startsWith("devup://"));
    if (link) handleLink(link);
  });
  app.on("window-all-closed", () => app.quit());
}

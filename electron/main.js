const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("path");
const { spawn } = require("child_process");

const isDev = !app.isPackaged;
const backendHost = process.env.SECURITY_CHECK_HOST || "127.0.0.1";
const backendPort = process.env.SECURITY_CHECK_PORT || "8765";
const backendUrl = `http://${backendHost}:${backendPort}`;
let backendProcess = null;

function resolvePython() {
  return process.env.PYTHON_EXECUTABLE || "python3";
}

function startBackend() {
  if (process.env.SECURITY_CHECK_BACKEND_URL) {
    return;
  }

  const python = resolvePython();
  backendProcess = spawn(
    python,
    ["-m", "app.server"],
    {
      cwd: app.getAppPath(),
      env: {
        ...process.env,
        SECURITY_CHECK_HOST: backendHost,
        SECURITY_CHECK_PORT: backendPort,
      },
      stdio: isDev ? "inherit" : "ignore",
    },
  );

  backendProcess.on("exit", () => {
    backendProcess = null;
  });
}

function stopBackend() {
  if (backendProcess && !backendProcess.killed) {
    backendProcess.kill();
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1480,
    height: 960,
    minWidth: 1180,
    minHeight: 780,
    backgroundColor: "#f6f0e7",
    titleBarStyle: "hiddenInset",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const rendererUrl = process.env.SECURITY_CHECK_RENDERER_URL;
  if (rendererUrl) {
    win.loadURL(rendererUrl);
    win.webContents.openDevTools({ mode: "detach" });
    return;
  }

  win.loadFile(path.join(app.getAppPath(), "dist", "index.html"));
}

app.whenReady().then(() => {
  startBackend();

  ipcMain.handle("security-check:get-runtime", () => ({
    backendUrl: process.env.SECURITY_CHECK_BACKEND_URL || backendUrl,
    isDev,
    platform: process.platform,
  }));

  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("before-quit", () => {
  stopBackend();
});

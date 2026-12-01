import { app, BrowserWindow, clipboard, ipcMain, net, safeStorage, session, shell } from "electron";
import electronUpdater from "electron-updater";
import { join } from "node:path";
import type { AccountInput, Result } from "../shared/types.ts";
import { fetchProfile, RateLimitError } from "./hubris.ts";
import { addLastSeason } from "./opgg.ts";
import { denyAllPermissions, isOwnRenderer } from "./security.ts";
import { createSecretClipboard } from "./secretClipboard.ts";
import { createUpdates } from "./updates.ts";
import { chooseUserData } from "./userData.ts";
import { createVault } from "./vault.ts";

// Before the single instance lock, safeStorage or any session touch userData.
const userData = chooseUserData(app.getPath("appData"), app.commandLine.hasSwitch("user-data-dir"));
if (userData) app.setPath("userData", userData);

const devUrl = app.isPackaged ? undefined : process.env.ELECTRON_RENDERER_URL;
const indexFile = join(import.meta.dirname, "../renderer/index.html");

let rendererId: number | undefined;
const rendererOrigin = { webContentsId: () => rendererId, indexFile, devUrl };

const ensureEncryption = async () => {
  if (!(await safeStorage.isAsyncEncryptionAvailable())) {
    throw new Error("Windows encryption is not available, so the vault stays closed.");
  }
};

const registerIpc = () => {
  const vault = createVault(join(app.getPath("userData"), "vault.bin"), {
    encrypt: async (text) => {
      await ensureEncryption();
      return safeStorage.encryptStringAsync(text);
    },
    decrypt: async (data) => {
      await ensureEncryption();
      return (await safeStorage.decryptStringAsync(data)).result;
    },
  });

  const handle = <A extends unknown[]>(channel: string, task: (...args: A) => Promise<unknown>) => {
    ipcMain.handle(channel, async (event, ...args): Promise<Result<unknown>> => {
      try {
        if (!isOwnRenderer(event.sender, event.senderFrame, rendererOrigin)) {
          throw new Error("Blocked request.");
        }
        return { ok: true, value: await task(...(args as A)) };
      } catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : String(error),
          rateLimited: error instanceof RateLimitError,
        };
      }
    });
  };

  handle("vault:list", () => vault.list());
  handle("vault:create", (input: AccountInput) => vault.create(input));
  handle("vault:update", (id: string, input: AccountInput) => vault.update(id, input));
  handle("vault:remove", (id: string) => vault.remove(id));
  handle("vault:refresh", async (id: string) => {
    const account = await vault.get(id);
    const request = (url: string, init: RequestInit) => net.fetch(url, init);
    const profile = await fetchProfile(request, account);
    const complete = await addLastSeason(request, account.region, account.profile, profile);
    return vault.setProfile(account, complete);
  });
  const secrets = createSecretClipboard(clipboard);
  handle("clipboard:copy", async (text: string, secret: boolean) =>
    secrets.copy(String(text), secret === true),
  );
  // Reading the clipboard is asynchronous, so quitting waits for it once.
  app.on("will-quit", (event) => {
    if (!secrets.isPending()) return;
    event.preventDefault();
    void secrets.clearNow().finally(() => app.quit());
  });

  const updates = createUpdates({
    // Only the installed app can be updated.
    updater: app.isPackaged ? electronUpdater.autoUpdater : null,
    version: app.getVersion(),
    onChange: (status) => {
      for (const window of BrowserWindow.getAllWindows()) {
        window.webContents.send("updates:changed", status);
      }
    },
    beforeRestart: async () => {
      await secrets.clearNow();
      // The vault runs one operation at a time, so this waits for pending saves.
      await vault.list().catch(() => {});
    },
  });
  handle("updates:status", async () => updates.status());
  handle("updates:check", () => updates.checkNow());
  return updates;
};

const createWindow = () => {
  const window = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: "hubris.gg",
    backgroundColor: "#1b1b1b",
    autoHideMenuBar: true,
    // The app draws its own top bar. Windows only adds its window buttons on
    // top of it, which keeps snap layouts working.
    titleBarStyle: "hidden",
    titleBarOverlay: { color: "#1b1b1b", symbolColor: "#a1a1a1", height: 48 },
    webPreferences: {
      preload: join(import.meta.dirname, "../preload/index.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  if (app.isPackaged) window.removeMenu();
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://hubris.gg/")) void shell.openExternal(url);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event) => event.preventDefault());
  rendererId = window.webContents.id;
  window.on("closed", () => {
    rendererId = undefined;
  });
  if (devUrl) void window.loadURL(devUrl);
  else void window.loadFile(indexFile);
};

// A second instance would write the same vault file, so focus the first one instead.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const [window] = BrowserWindow.getAllWindows();
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  void app.whenReady().then(() => {
    denyAllPermissions(session.defaultSession);
    const updates = registerIpc();
    createWindow();
    void updates.checkInBackground();
  });
  app.on("window-all-closed", () => app.quit());
}

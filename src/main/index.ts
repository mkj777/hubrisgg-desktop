import { app, clipboard, ipcMain, net, safeStorage, session, shell as electronShell } from "electron";
import electronUpdater from "electron-updater";
import { join } from "node:path";
import type { AccountInput, Result } from "../shared/types.ts";
import { fetchProfile, RateLimitError } from "./hubris.ts";
import { addLastSeason } from "./opgg.ts";
import { decideUrl } from "./navigation.ts";
import { denyAllPermissions } from "./security.ts";
import { createShell, type Shell } from "./shell.ts";
import { createSecretClipboard } from "./secretClipboard.ts";
import { createUpdates } from "./updates.ts";
import { chooseUserData } from "./userData.ts";
import { createVault } from "./vault.ts";

// Before the single instance lock, safeStorage or any session touch userData.
const userData = chooseUserData(app.getPath("appData"), app.commandLine.hasSwitch("user-data-dir"));
if (userData) app.setPath("userData", userData);

const devUrl = app.isPackaged ? undefined : process.env.ELECTRON_RENDERER_URL;

// Set once the window exists. Every IPC channel asks it who the sender is.
let shell: Shell | undefined;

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

  const handle = <A extends unknown[]>(
    channel: string,
    from: "vault" | "topbar",
    task: (...args: A) => Promise<unknown>,
  ) => {
    ipcMain.handle(channel, async (event, ...args): Promise<Result<unknown>> => {
      try {
        const allowed = from === "vault" ? shell?.isVault(event) : shell?.isTopbar(event);
        if (!allowed) {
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

  handle("vault:list", "vault", () => vault.list());
  handle("vault:create", "vault", (input: AccountInput) => vault.create(input));
  handle("vault:update", "vault", (id: string, input: AccountInput) => vault.update(id, input));
  handle("vault:remove", "vault", (id: string) => vault.remove(id));
  handle("vault:refresh", "vault", async (id: string) => {
    const account = await vault.get(id);
    const request = (url: string, init: RequestInit) => net.fetch(url, init);
    const profile = await fetchProfile(request, account);
    const complete = await addLastSeason(request, account.region, account.profile, profile);
    return vault.setProfile(account, complete);
  });
  const secrets = createSecretClipboard(clipboard);
  handle("clipboard:copy", "vault", async (text: string, secret: boolean) =>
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
      shell?.sendToTopbar("updates:changed", status);
    },
    beforeRestart: async () => {
      await secrets.clearNow();
      // The vault runs one operation at a time, so this waits for pending saves.
      await vault.list().catch(() => {});
    },
  });
  handle("updates:status", "topbar", async () => updates.status());
  handle("updates:check", "topbar", () => updates.checkNow());
  return updates;
};

// https only, whatever asks for it.
const openExternal = (url: string) => {
  if (decideUrl(url) !== "drop") void electronShell.openExternal(url);
};

const createWindow = () => {
  shell = createShell({
    preloadDir: join(import.meta.dirname, "../preload"),
    rendererDir: join(import.meta.dirname, "../renderer"),
    devUrl,
    openExternal,
  });
  shell.window.on("closed", () => {
    shell = undefined;
    app.quit();
  });
};

// A second instance would write the same vault file, so focus the first one instead.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    shell?.focus();
  });
  void app.whenReady().then(() => {
    denyAllPermissions(session.defaultSession);
    const updates = registerIpc();
    createWindow();
    void updates.checkInBackground();
  });
}

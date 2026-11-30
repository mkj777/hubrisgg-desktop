import type { UpdateState, UpdateStatus } from "../shared/updates.ts";

/** The part of electron-updater's `autoUpdater` that is used. */
export type Updater = {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  on(event: "update-available" | "update-downloaded", listener: (info: { version: string }) => void): unknown;
  on(event: "update-not-available", listener: () => void): unknown;
  on(event: "download-progress", listener: (progress: { percent: number }) => void): unknown;
  on(event: "error", listener: (error: Error) => void): unknown;
  checkForUpdates(): Promise<{ downloadPromise?: Promise<unknown> | null } | null>;
  quitAndInstall(isSilent: boolean, isForceRunAfter: boolean): void;
};

/**
 * Two ways to an update. At start the app looks in the background and says
 * nothing: a found update is installed when the app closes. When the user asks
 * (`checkNow`), it is installed as soon as it is there and the app restarts.
 */
export const createUpdates = ({
  updater,
  version,
  onChange,
  beforeRestart,
}: {
  /** Null where updates cannot work. */
  updater: Updater | null;
  version: string;
  onChange: (status: UpdateStatus) => void;
  /** Finishes what must not be cut off by the installer. */
  beforeRestart: () => Promise<void>;
}) => {
  let current: UpdateState = { state: updater ? "idle" : "unsupported" };
  let restartWanted = false;
  /** True once the installer was asked to start. */
  let installing = false;

  const status = (): UpdateStatus => ({ ...current, version });
  const set = (next: UpdateState) => {
    current = next;
    onChange(status());
  };

  const fail = (error: unknown) => {
    // A background check stays quiet, for example without a network.
    const asked = restartWanted;
    restartWanted = false;
    if (!asked) return set({ state: "idle" });
    set({ state: "failed", error: error instanceof Error ? error.message : String(error) });
  };

  const restart = async (next: string) => {
    if (!updater) return;
    restartWanted = false;
    set({ state: "restarting", next });
    try {
      await beforeRestart();
      installing = true;
      // Silent, and start the app again afterwards.
      updater.quitAndInstall(true, true);
    } catch (error) {
      restartWanted = true;
      fail(error);
    }
  };

  const check = async () => {
    if (!updater) return;
    set({ state: "checking" });
    try {
      const result = await updater.checkForUpdates();
      // The download runs on its own; its failure also arrives as an "error" event.
      result?.downloadPromise?.catch(() => {});
    } catch {
      // Reported through the "error" event.
    }
  };

  if (updater) {
    updater.autoDownload = true;
    updater.autoInstallOnAppQuit = true;
    updater.on("update-not-available", () => {
      restartWanted = false;
      set({ state: "upToDate" });
    });
    updater.on("update-available", (info) =>
      set({ state: "downloading", next: info.version, percent: 0 }),
    );
    updater.on("download-progress", ({ percent }) => {
      if (current.state === "downloading") set({ ...current, percent: Math.floor(percent) });
    });
    updater.on("update-downloaded", (info) => {
      if (restartWanted) void restart(info.version);
      else set({ state: "ready", next: info.version });
    });
    updater.on("error", (error) => {
      if (installing) {
        // The installer did not start. The user asked for it, so this is shown.
        installing = false;
        restartWanted = true;
        return fail(error);
      }
      // electron-updater can still report a late file error after a finished
      // download. The update stays ready to install.
      if (current.state === "ready" || current.state === "restarting") return;
      fail(error);
    });
  }

  return {
    status,
    checkInBackground: check,
    async checkNow() {
      if (!updater || current.state === "restarting") return;
      restartWanted = true;
      if (current.state === "ready") return restart(current.next);
      // A running check or download is joined.
      if (current.state === "checking" || current.state === "downloading") return;
      await check();
    },
  };
};

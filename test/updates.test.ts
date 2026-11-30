import { describe, expect, it } from "vitest";
import { createUpdates, type Updater } from "../src/main/updates.ts";
import type { UpdateStatus } from "../src/shared/updates.ts";

const setup = () => {
  const listeners = new Map<string, (payload?: unknown) => void>();
  const calls: string[] = [];
  const emit = (event: string, payload?: unknown) => listeners.get(event)!(payload);
  const updater = {
    autoDownload: false,
    autoInstallOnAppQuit: false,
    on: (event: string, listener: (payload?: unknown) => void) => listeners.set(event, listener),
    checkForUpdates: async () => {
      calls.push("check");
      return null;
    },
    quitAndInstall: (silent: boolean, runAfter: boolean) =>
      void calls.push(`install ${silent} ${runAfter}`),
  };
  const seen: UpdateStatus[] = [];
  const updates = createUpdates({
    updater: updater as unknown as Updater,
    version: "0.1.0",
    onChange: (status) => seen.push(status),
    beforeRestart: async () => void calls.push("prepare"),
  });
  const found = () => {
    emit("update-available", { version: "0.2.0" });
    emit("update-downloaded", { version: "0.2.0" });
  };
  // Lets the restart, which waits for `beforeRestart`, finish.
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  return { updater, updates, calls, seen, emit, found, settle };
};

describe("updates", () => {
  it("downloads on its own and installs when the app closes", () => {
    const { updater } = setup();
    expect(updater.autoDownload).toBe(true);
    expect(updater.autoInstallOnAppQuit).toBe(true);
  });

  it("does not restart for an update found at start", async () => {
    const { updates, calls, found, settle } = setup();
    await updates.checkInBackground();
    found();
    await settle();
    expect(calls).toEqual(["check"]);
    expect(updates.status()).toEqual({ state: "ready", next: "0.2.0", version: "0.1.0" });
  });

  it("installs and restarts when the user asked, after preparing", async () => {
    const { updates, calls, found, settle } = setup();
    await updates.checkNow();
    found();
    await settle();
    expect(calls).toEqual(["check", "prepare", "install true true"]);
    expect(updates.status().state).toBe("restarting");
  });

  it("restarts at once for an update that is already downloaded", async () => {
    const { updates, calls, found, settle } = setup();
    await updates.checkInBackground();
    found();
    await updates.checkNow();
    await settle();
    expect(calls).toEqual(["check", "prepare", "install true true"]);
  });

  it("joins a running download instead of checking again", async () => {
    const { updates, calls, emit, settle } = setup();
    await updates.checkInBackground();
    emit("update-available", { version: "0.2.0" });
    await updates.checkNow();
    emit("download-progress", { percent: 41.7 });
    expect(updates.status()).toMatchObject({ state: "downloading", percent: 41 });
    emit("update-downloaded", { version: "0.2.0" });
    await settle();
    expect(calls).toEqual(["check", "prepare", "install true true"]);
  });

  it("starts only one restart for two clicks", async () => {
    const { updates, calls, found, settle } = setup();
    await updates.checkInBackground();
    found();
    await Promise.all([updates.checkNow(), updates.checkNow()]);
    await settle();
    expect(calls.filter((call) => call.startsWith("install"))).toHaveLength(1);
  });

  it("keeps a failed background check quiet, but shows a failed asked one", async () => {
    const { updates, emit } = setup();
    await updates.checkInBackground();
    emit("error", new Error("offline"));
    expect(updates.status().state).toBe("idle");
    await updates.checkNow();
    emit("error", new Error("offline"));
    expect(updates.status()).toMatchObject({ state: "failed", error: "offline" });
  });

  it("forgets the wish to restart once nothing was found or it failed", async () => {
    const { updates, calls, emit, found, settle } = setup();
    await updates.checkNow();
    emit("update-not-available");
    await updates.checkInBackground();
    found();
    await settle();
    expect(calls).toEqual(["check", "check"]);
  });

  it("shows an installer that did not start", async () => {
    const { updater, updates, emit, found, settle } = setup();
    // electron-updater reports this from inside quitAndInstall and stays open.
    updater.quitAndInstall = () => void emit("error", new Error("installer missing")) as undefined;
    await updates.checkNow();
    found();
    await settle();
    expect(updates.status()).toMatchObject({ state: "failed", error: "installer missing" });
  });

  it("keeps a downloaded update through a late error", async () => {
    const { updates, emit, found } = setup();
    await updates.checkInBackground();
    found();
    emit("error", new Error("block map not copied"));
    expect(updates.status()).toMatchObject({ state: "ready", next: "0.2.0" });
  });

  it("restarts once, without a failure, when a late error arrives while preparing", async () => {
    const { updates, calls, emit, found, settle } = setup();
    await updates.checkNow();
    found();
    emit("error", new Error("block map not copied"));
    await settle();
    expect(calls).toEqual(["check", "prepare", "install true true"]);
    expect(updates.status().state).toBe("restarting");
  });

  it("does nothing where updates are not supported", async () => {
    const updates = createUpdates({
      updater: null,
      version: "0.1.0",
      onChange: () => {},
      beforeRestart: async () => {},
    });
    await updates.checkInBackground();
    await updates.checkNow();
    expect(updates.status()).toEqual({ state: "unsupported", version: "0.1.0" });
  });
});

import { pathToFileURL } from "node:url";
import type { Session } from "electron";
import { describe, expect, it } from "vitest";
import { denyAllPermissions, isOwnRenderer } from "../src/main/security.ts";

const indexFile = "C:/app/out/renderer/index.html";
const fileUrl = pathToFileURL(indexFile).href;
const frame = (url: string) => ({ url });
const check = (url: string, opts: { id?: number; devUrl?: string; sub?: boolean; nul?: boolean } = {}) => {
  const main = frame(url);
  const senderFrame = opts.nul ? null : opts.sub ? frame(url) : main;
  return isOwnRenderer({ id: opts.id ?? 1, mainFrame: main }, senderFrame, {
    webContentsId: () => 1,
    indexFile,
    devUrl: opts.devUrl,
  });
};

describe("isOwnRenderer", () => {
  it("accepts the main frame showing our index file", () => {
    expect(check(fileUrl)).toBe(true);
    expect(check(fileUrl + "#/x")).toBe(true);
  });
  it("rejects a null sender frame", () => expect(check(fileUrl, { nul: true })).toBe(false));
  it("rejects a sub frame", () => expect(check(fileUrl, { sub: true })).toBe(false));
  it("rejects another webContents", () => expect(check(fileUrl, { id: 2 })).toBe(false));
  it("rejects other pages and origins", () => {
    expect(check("https://hubris.gg/")).toBe(false);
    expect(check("file:///C:/other/index.html")).toBe(false);
    expect(check("not a url")).toBe(false);
  });
  it("rejects when there is no window", () => {
    const main = frame(fileUrl);
    expect(
      isOwnRenderer({ id: 1, mainFrame: main }, main, {
        webContentsId: () => undefined,
        indexFile,
      }),
    ).toBe(false);
  });
  it("uses the dev server origin in development only", () => {
    const dev = { devUrl: "http://localhost:5173/" };
    expect(check("http://localhost:5173/index.html", dev)).toBe(true);
    expect(check("http://localhost:9999/", dev)).toBe(false);
    expect(check(fileUrl, dev)).toBe(false);
    expect(check("http://localhost:5173/")).toBe(false);
  });
});

describe("denyAllPermissions", () => {
  it("denies requests, checks and devices", () => {
    const handlers: Record<string, (...args: unknown[]) => unknown> = {};
    const on = (name: string) => (handler: (...args: unknown[]) => unknown) => {
      handlers[name] = handler;
    };
    denyAllPermissions({
      setPermissionRequestHandler: on("request"),
      setPermissionCheckHandler: on("check"),
      setDevicePermissionHandler: on("device"),
    } as unknown as Session);
    let granted: unknown;
    handlers.request({}, "media", (value: boolean) => (granted = value));
    expect(granted).toBe(false);
    expect(handlers.check()).toBe(false);
    expect(handlers.device()).toBe(false);
  });
});

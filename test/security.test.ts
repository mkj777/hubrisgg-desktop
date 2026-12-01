import { pathToFileURL } from "node:url";
import type { Session } from "electron";
import { describe, expect, it } from "vitest";
import {
  allowSitePermission,
  denyAllPermissions,
  isOwnPage,
  isSitePage,
  parseGap,
  parseSidebarClick,
  restrictSitePermissions,
  switchesToWebsite,
} from "../src/main/security.ts";

const file = "C:/app/out/renderer/shell.html";
const fileUrl = pathToFileURL(file).href;
const frame = (url: string) => ({ url });
const check = (url: string, opts: { id?: number; devUrl?: string; sub?: boolean; nul?: boolean } = {}) => {
  const main = frame(url);
  const senderFrame = opts.nul ? null : opts.sub ? frame(url) : main;
  return isOwnPage({ id: opts.id ?? 1, mainFrame: main }, senderFrame, {
    webContentsId: () => 1,
    file,
    devUrl: opts.devUrl,
  });
};

describe("isOwnPage", () => {
  it("accepts the main frame showing our html file", () => {
    expect(check(fileUrl)).toBe(true);
    expect(check(fileUrl + "#/x")).toBe(true);
  });
  it("rejects a null sender frame", () => expect(check(fileUrl, { nul: true })).toBe(false));
  it("rejects a sub frame", () => expect(check(fileUrl, { sub: true })).toBe(false));
  it("rejects another webContents", () => expect(check(fileUrl, { id: 2 })).toBe(false));
  it("rejects other pages and origins", () => {
    expect(check("https://hubris.gg/")).toBe(false);
    expect(check("file:///C:/other/index.html")).toBe(false);
    expect(check(pathToFileURL("C:/app/out/renderer/index.html").href)).toBe(false);
    expect(check("not a url")).toBe(false);
  });
  it("rejects when there is no view", () => {
    const main = frame(fileUrl);
    expect(
      isOwnPage({ id: 1, mainFrame: main }, main, { webContentsId: () => undefined, file }),
    ).toBe(false);
  });
  it("uses the dev server page in development only", () => {
    const dev = { devUrl: "http://localhost:5173/shell.html" };
    expect(check("http://localhost:5173/shell.html", dev)).toBe(true);
    expect(check("http://localhost:5173/", dev)).toBe(false);
    expect(check("http://localhost:9999/shell.html", dev)).toBe(false);
    expect(check(fileUrl, dev)).toBe(false);
    expect(check("http://localhost:5173/shell.html")).toBe(false);
  });
  it("treats the dev server root and index.html as the same page", () => {
    const dev = { devUrl: "http://localhost:5173" };
    expect(check("http://localhost:5173/", dev)).toBe(true);
    expect(check("http://localhost:5173/index.html", dev)).toBe(true);
    expect(check("http://localhost:5173/shell.html", dev)).toBe(false);
  });
});

describe("isSitePage", () => {
  const site = (url: string, opts: { id?: number; sub?: boolean; nul?: boolean } = {}) => {
    const main = frame(url);
    const senderFrame = opts.nul ? null : opts.sub ? frame(url) : main;
    return isSitePage({ id: opts.id ?? 7, mainFrame: main }, senderFrame, () => 7);
  };
  it("accepts the main frame on https://hubris.gg", () => {
    expect(site("https://hubris.gg/")).toBe(true);
    expect(site("https://hubris.gg/about?x=1#y")).toBe(true);
  });
  it("rejects other origins", () => {
    expect(site("https://evil.example/")).toBe(false);
    expect(site("https://hubris.gg.evil.example/")).toBe(false);
    expect(site("http://hubris.gg/")).toBe(false);
    expect(site("https://hubris.gg:8443/")).toBe(false);
    expect(site("chrome-error://chromewebdata/")).toBe(false);
  });
  it("rejects sub frames, null frames and other views", () => {
    expect(site("https://hubris.gg/", { sub: true })).toBe(false);
    expect(site("https://hubris.gg/", { nul: true })).toBe(false);
    expect(site("https://hubris.gg/", { id: 8 })).toBe(false);
  });
});

describe("parseGap", () => {
  it("takes a finite number from 0 to 2000", () => {
    expect(parseGap(0)).toBe(0);
    expect(parseGap(256)).toBe(256);
    expect(parseGap(255.6)).toBe(256);
    expect(parseGap(2000)).toBe(2000);
  });
  it("drops everything else", () => {
    for (const value of [-1, 2001, NaN, Infinity, "256", null, undefined, {}, [256], 256n]) {
      expect(parseGap(value)).toBeNull();
    }
  });
});

describe("parseSidebarClick", () => {
  it("takes a small plain object of short strings", () => {
    expect(parseSidebarClick({ slot: "sidebar-menu-button", text: "About", href: "/about" })).toEqual({
      slot: "sidebar-menu-button",
      text: "About",
      href: "/about",
    });
    expect(parseSidebarClick({ slot: "sidebar", text: "", href: null })?.href).toBeNull();
  });
  it("drops anything else", () => {
    expect(parseSidebarClick(null)).toBeNull();
    expect(parseSidebarClick("sidebar")).toBeNull();
    expect(parseSidebarClick([])).toBeNull();
    expect(parseSidebarClick({ slot: 1, text: "", href: null })).toBeNull();
    expect(parseSidebarClick({ slot: "s", text: "x".repeat(201), href: null })).toBeNull();
    expect(parseSidebarClick({ slot: "s", text: "", href: 5 })).toBeNull();
    expect(parseSidebarClick({ slot: "s", text: "", href: null, more: 1 })).toBeNull();
    expect(parseSidebarClick(new (class Click {})())).toBeNull();
  });
  it("lets only entries switch to the website", () => {
    const click = (slot: string) => ({ slot, text: "", href: null });
    expect(switchesToWebsite(click("sidebar-menu-button"))).toBe(true);
    expect(switchesToWebsite(click("sidebar-trigger"))).toBe(false);
    expect(switchesToWebsite(click("sidebar-rail"))).toBe(false);
    expect(switchesToWebsite({ slot: "sidebar-menu-button", text: "About", href: "/about" })).toBe(true);
    expect(switchesToWebsite({ slot: "sidebar-menu-button", text: "", href: "https://hubris.gg/x" })).toBe(true);
  });
  it("keeps links to other sites on the vault tab", () => {
    const link = (href: string) => ({ slot: "sidebar-menu-button", text: "", href });
    expect(switchesToWebsite(link("https://op.gg/"))).toBe(false);
    expect(switchesToWebsite(link("javascript:alert(1)"))).toBe(false);
  });
});

type Handler = (...args: unknown[]) => unknown;
const handlers = (install: (session: Session) => void) => {
  const found: Record<string, Handler> = {};
  const on = (name: string) => (handler: Handler) => {
    found[name] = handler;
  };
  install({
    setPermissionRequestHandler: on("request"),
    setPermissionCheckHandler: on("check"),
    setDevicePermissionHandler: on("device"),
  } as unknown as Session);
  return found;
};

describe("denyAllPermissions", () => {
  it("denies requests, checks and devices", () => {
    const found = handlers(denyAllPermissions);
    let granted: unknown;
    found.request({}, "media", (value: boolean) => (granted = value));
    expect(granted).toBe(false);
    expect(found.check()).toBe(false);
    expect(found.device()).toBe(false);
  });
});

describe("site permissions", () => {
  it("allows only the copy buttons of hubris.gg", () => {
    expect(allowSitePermission("clipboard-sanitized-write", "https://hubris.gg")).toBe(true);
    expect(allowSitePermission("clipboard-sanitized-write", "https://hubris.gg/about")).toBe(true);
    expect(allowSitePermission("clipboard-sanitized-write", "https://evil.example")).toBe(false);
    expect(allowSitePermission("clipboard-read", "https://hubris.gg")).toBe(false);
    expect(allowSitePermission("media", "https://hubris.gg")).toBe(false);
    expect(allowSitePermission("notifications", "https://hubris.gg")).toBe(false);
  });
  it("installs the rule on requests and checks, and denies devices", () => {
    const found = handlers(restrictSitePermissions);
    const ask = (permission: string, requestingUrl: string) => {
      let granted: unknown;
      found.request({}, permission, (value: boolean) => (granted = value), { requestingUrl });
      return granted;
    };
    expect(ask("clipboard-sanitized-write", "https://hubris.gg/")).toBe(true);
    expect(ask("clipboard-read", "https://hubris.gg/")).toBe(false);
    expect(ask("clipboard-sanitized-write", "https://evil.example/")).toBe(false);
    expect(found.check({}, "clipboard-sanitized-write", "https://hubris.gg")).toBe(true);
    expect(found.check({}, "geolocation", "https://hubris.gg")).toBe(false);
    expect(found.device()).toBe(false);
  });
});

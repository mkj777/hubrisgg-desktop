import { describe, expect, it } from "vitest";
import { computeLayout, showsError, TOPBAR_HEIGHT, type LayoutState } from "../src/main/layout.ts";

const size = { width: 1200, height: 800 };
const base: LayoutState = { tab: "website", menuOpen: false, siteFailed: false, gap: 256 };
const layout = (change: Partial<LayoutState> = {}, s = size) =>
  computeLayout(s, { ...base, ...change });

describe("computeLayout", () => {
  it("puts the bar on top and the website below it", () => {
    const { topbar, site, topbarEnlarged } = layout();
    expect(topbar).toEqual({ x: 0, y: 0, width: 1200, height: TOPBAR_HEIGHT });
    expect(site).toEqual({ x: 0, y: TOPBAR_HEIGHT, width: 1200, height: 800 - TOPBAR_HEIGHT });
    expect(topbarEnlarged).toBe(false);
  });
  it("shows the vault only on the vault tab, next to the website's sidebar", () => {
    expect(layout().vaultVisible).toBe(false);
    const { vault, vaultVisible } = layout({ tab: "vault" });
    expect(vaultVisible).toBe(true);
    expect(vault).toEqual({ x: 256, y: TOPBAR_HEIGHT, width: 1200 - 256, height: 800 - TOPBAR_HEIGHT });
  });
  it("covers the whole content area when the sidebar is folded or missing", () => {
    expect(layout({ tab: "vault", gap: 0 }).vault).toMatchObject({ x: 0, width: 1200 });
  });
  it("follows the window size", () => {
    const { vault, site, topbar } = layout({ tab: "vault" }, { width: 900, height: 600 });
    expect(topbar.width).toBe(900);
    expect(site.height).toBe(600 - TOPBAR_HEIGHT);
    expect(vault).toMatchObject({ x: 256, width: 900 - 256 });
  });
  it("covers the window with the bar while a menu is open", () => {
    const { topbar, topbarEnlarged } = layout({ menuOpen: true });
    expect(topbarEnlarged).toBe(true);
    expect(topbar).toEqual({ x: 0, y: 0, width: 1200, height: 800 });
  });
  it("covers the window with the bar for the error screen", () => {
    expect(layout({ siteFailed: true }).topbar.height).toBe(800);
  });
  it("keeps the vault tab usable offline, without the error screen", () => {
    const { topbar, vault } = layout({ siteFailed: true, tab: "vault" });
    expect(topbar.height).toBe(TOPBAR_HEIGHT);
    expect(vault).toMatchObject({ x: 0, width: 1200 });
  });
  it("sanitizes the reported sidebar width", () => {
    expect(layout({ tab: "vault", gap: -5 }).vault.x).toBe(0);
    expect(layout({ tab: "vault", gap: NaN }).vault.x).toBe(0);
    expect(layout({ tab: "vault", gap: 5000 }).vault).toMatchObject({ x: 1200, width: 0 });
    expect(layout({ tab: "vault", gap: 255.6 }).vault.x).toBe(256);
  });
  it("never returns negative sizes", () => {
    const { site, vault } = layout({ tab: "vault" }, { width: 100, height: 10 });
    expect(site.height).toBe(0);
    expect(vault.height).toBe(0);
  });
});

describe("showsError", () => {
  it("belongs to the website tab", () => {
    expect(showsError({ tab: "website", siteFailed: true })).toBe(true);
    expect(showsError({ tab: "vault", siteFailed: true })).toBe(false);
    expect(showsError({ tab: "website", siteFailed: false })).toBe(false);
  });
});

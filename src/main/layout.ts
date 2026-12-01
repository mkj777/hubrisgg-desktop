import type { Tab } from "../shared/shell.ts";

export const TOPBAR_HEIGHT = 44;

export type Rect = { x: number; y: number; width: number; height: number };

export type LayoutState = {
  tab: Tab;
  menuOpen: boolean;
  siteFailed: boolean;
  /** Width of the website's sidebar, as reported by the website. */
  gap: number;
};

/** The error screen belongs to the website, so the vault tab never shows it. */
export const showsError = (state: Pick<LayoutState, "tab" | "siteFailed">) =>
  state.siteFailed && state.tab === "website";

export type Layout = {
  topbar: Rect;
  /** The bar covers the window while a menu or the error screen needs room. */
  topbarEnlarged: boolean;
  site: Rect;
  vault: Rect;
  vaultVisible: boolean;
};

export const computeLayout = (
  size: { width: number; height: number },
  state: LayoutState,
): Layout => {
  const width = Math.max(0, size.width);
  const height = Math.max(0, size.height);
  const below = Math.max(0, height - TOPBAR_HEIGHT);
  // Without a working website there is no sidebar to leave visible.
  const gap = state.siteFailed ? 0 : Math.min(width, Math.max(0, Math.round(state.gap) || 0));
  const topbarEnlarged = state.menuOpen || showsError(state);
  return {
    topbar: { x: 0, y: 0, width, height: topbarEnlarged ? height : Math.min(height, TOPBAR_HEIGHT) },
    topbarEnlarged,
    site: { x: 0, y: TOPBAR_HEIGHT, width, height: below },
    vault: { x: gap, y: TOPBAR_HEIGHT, width: width - gap, height: below },
    vaultVisible: state.tab === "vault",
  };
};

import { app, BaseWindow, ipcMain, WebContentsView, type WebContents } from "electron";
import { join } from "node:path";
import type { ShellState, Tab } from "../shared/shell.ts";
import { computeLayout, type LayoutState } from "./layout.ts";
import { decideUrl, shortcutFor, SITE_URL } from "./navigation.ts";
import {
  isOwnPage,
  isSitePage,
  parseGap,
  parseSidebarClick,
  restrictSitePermissions,
  switchesToWebsite,
  type PageOrigin,
} from "./security.ts";

const BACKGROUND = "#151515";
const SITE_PARTITION = "persist:hubris";

type Sender = { sender: WebContents; senderFrame: WebContents["mainFrame"] | null };

/**
 * One window with three views: the website at the bottom, the vault above it
 * (only on the vault tab, to the right of the website's sidebar) and the top
 * bar on top of both. Main owns the state and pushes it to the top bar.
 */
export const createShell = ({
  preloadDir,
  rendererDir,
  devUrl,
  openExternal,
}: {
  preloadDir: string;
  rendererDir: string;
  /** The dev server, in development only. */
  devUrl?: string;
  openExternal: (url: string) => void;
}) => {
  const window = new BaseWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: "hubris.gg",
    backgroundColor: BACKGROUND,
    // The app draws its own top bar. Windows only adds its window buttons on
    // top of it, which keeps snap layouts working.
    titleBarStyle: "hidden",
    titleBarOverlay: { color: BACKGROUND, symbolColor: "#d4d4d4", height: 44 },
  });
  // In development the default menu stays for devtools and reload.
  if (app.isPackaged) window.removeMenu();

  const view = (preload: string, partition?: string) =>
    new WebContentsView({
      webPreferences: {
        preload: join(preloadDir, preload),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        ...(partition ? { partition } : {}),
      },
    });
  const site = view("site.cjs", SITE_PARTITION);
  const vault = view("index.cjs");
  const topbar = view("shell.cjs");
  restrictSitePermissions(site.webContents.session);

  const pages = {
    vault: { file: join(rendererDir, "index.html"), url: devUrl },
    topbar: {
      file: join(rendererDir, "shell.html"),
      url: devUrl ? new URL("shell.html", devUrl).href : undefined,
    },
  };
  const origin = (name: keyof typeof pages, contents: WebContents): PageOrigin => ({
    webContentsId: () => (contents.isDestroyed() ? undefined : contents.id),
    file: pages[name].file,
    devUrl: pages[name].url,
  });
  const vaultOrigin = origin("vault", vault.webContents);
  const topbarOrigin = origin("topbar", topbar.webContents);
  const siteId = () => (site.webContents.isDestroyed() ? undefined : site.webContents.id);

  let layoutState: LayoutState = { tab: "website", menuOpen: false, siteFailed: false, gap: 0 };
  let loading = false;
  let loadFailed = false;
  let everLoaded = false;
  let lastPushed = "";

  const stateNow = (): ShellState => {
    const history = site.webContents.navigationHistory;
    return {
      tab: layoutState.tab,
      canGoBack: history.canGoBack(),
      canGoForward: history.canGoForward(),
      loading,
      siteFailed: layoutState.siteFailed,
    };
  };

  const layout = () => {
    if (window.isDestroyed()) return;
    const [width, height] = window.getContentSize();
    const next = computeLayout({ width, height }, layoutState);
    site.setBounds(next.site);
    vault.setBounds(next.vault);
    vault.setVisible(next.vaultVisible);
    topbar.setBounds(next.topbar);
    // The enlarged bar is see-through, so the menu floats over the page.
    topbar.setBackgroundColor(next.topbarEnlarged ? "#00000000" : BACKGROUND);
  };

  const push = () => {
    if (topbar.webContents.isDestroyed()) return;
    const state = stateNow();
    const text = JSON.stringify(state);
    if (text === lastPushed) return;
    lastPushed = text;
    topbar.webContents.send("shell:state", state);
  };

  const update = (change: Partial<LayoutState> = {}) => {
    layoutState = { ...layoutState, ...change };
    layout();
    push();
  };

  const focusShown = () => {
    if (layoutState.menuOpen) return;
    const target = layoutState.siteFailed ? topbar : layoutState.tab === "vault" ? vault : site;
    target.webContents.focus();
  };

  const selectTab = (tab: Tab) => {
    update({ tab });
    focusShown();
  };

  const loadSite = (url: string) => {
    void site.webContents.loadURL(url).catch(() => {
      // A failed load is shown through did-fail-load.
    });
  };

  const goBack = () => {
    if (!site.webContents.navigationHistory.canGoBack()) return;
    selectTab("website");
    site.webContents.navigationHistory.goBack();
  };
  const goForward = () => {
    if (!site.webContents.navigationHistory.canGoForward()) return;
    selectTab("website");
    site.webContents.navigationHistory.goForward();
  };
  const reload = () => {
    selectTab("website");
    if (everLoaded) site.webContents.reload();
    else loadSite(SITE_URL);
  };

  // The site main frame stays on hubris.gg; everything else leaves it.
  // Without a user gesture to check, a page could flood the browser, so opens are throttled.
  let lastExternal = 0;
  const routeOut = (url: string) => {
    const decision = decideUrl(url);
    if (decision === "external" && Date.now() - lastExternal > 1000) {
      lastExternal = Date.now();
      openExternal(url);
    }
    return decision;
  };

  const sw = site.webContents;
  // The site has no reason to save files on its own.
  sw.session.on("will-download", (event) => event.preventDefault());
  sw.on("render-process-gone", () => {
    loading = false;
    loadFailed = true;
    update({ siteFailed: true, gap: 0 });
  });
  sw.setWindowOpenHandler(({ url }) => {
    if (routeOut(url) === "site") loadSite(url);
    return { action: "deny" };
  });
  // will-navigate does not see server redirects, so both are guarded.
  const guardSite = (event: { url: string; preventDefault: () => void }) => {
    if (routeOut(event.url) !== "site") event.preventDefault();
  };
  sw.on("will-navigate", guardSite);
  sw.on("will-redirect", (event) => {
    if (event.isMainFrame) guardSite(event);
  });
  // Safety net: whatever got through, the main frame never stays outside hubris.gg.
  sw.on("did-navigate", (_event, url) => {
    if (!url.startsWith("chrome-error:") && decideUrl(url) !== "site") loadSite(SITE_URL);
  });

  // The error page of a failed load also ends with did-finish-load, so a
  // failure is remembered until the next load starts.
  sw.on("did-start-loading", () => {
    loadFailed = false;
    loading = true;
    push();
  });
  sw.on("did-stop-loading", () => {
    loading = false;
    push();
  });
  sw.on("did-navigate-in-page", push);
  sw.on("did-navigate", push);
  sw.on("did-fail-load", (_event, code, _description, _url, isMainFrame) => {
    // -3 is a navigation that was replaced by another one.
    if (!isMainFrame || code === -3) return;
    loadFailed = true;
    update({ siteFailed: true, gap: 0 });
  });
  sw.on("did-finish-load", () => {
    if (loadFailed) return;
    everLoaded = true;
    if (layoutState.siteFailed) update({ siteFailed: false });
    else push();
  });

  // The vault may link to hubris.gg (the profile of an account).
  const vaultLink = (url: string) => {
    if (routeOut(url) !== "site") return;
    loadSite(url);
    selectTab("website");
  };
  vault.webContents.setWindowOpenHandler(({ url }) => {
    vaultLink(url);
    return { action: "deny" };
  });
  vault.webContents.on("will-navigate", (event) => {
    event.preventDefault();
    vaultLink(event.url);
  });

  topbar.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  topbar.webContents.on("will-navigate", (event) => event.preventDefault());

  const shortcuts = (contents: WebContents) =>
    contents.on("before-input-event", (event, input) => {
      const action = shortcutFor(input);
      if (!action) return;
      event.preventDefault();
      if (action === "back") goBack();
      else if (action === "forward") goForward();
      else if (action === "reload") reload();
      // The website folds its own sidebar; the vault follows the new width.
      else if (action === "toggle-sidebar") sw.send("site:toggle-sidebar");
      else {
        selectTab("website");
        sw.send("site:open-page", action);
      }
    });
  shortcuts(sw);
  shortcuts(topbar.webContents);
  shortcuts(vault.webContents);
  // A reloaded or crashed bar must not leave the window covered by an open menu.
  const resetMenu = () => {
    if (layoutState.menuOpen) update({ menuOpen: false });
  };
  topbar.webContents.on("did-start-loading", resetMenu);
  topbar.webContents.on("render-process-gone", resetMenu);

  // The website's own sidebar tells how much room it takes on the left.
  const fromSite = (event: Sender) => isSitePage(event.sender, event.senderFrame, siteId);
  ipcMain.on("site:gap", (event, value: unknown) => {
    const gap = parseGap(value);
    if (!fromSite(event) || gap === null || gap === layoutState.gap) return;
    update({ gap });
  });
  ipcMain.on("site:sidebar-click", (event, value: unknown) => {
    const click = parseSidebarClick(value);
    if (!fromSite(event) || !click || !switchesToWebsite(click)) return;
    if (layoutState.tab === "vault") selectTab("website");
  });

  // The top bar's own commands.
  const fromTopbar = (event: Sender) =>
    isOwnPage(event.sender, event.senderFrame, topbarOrigin);
  const command = (channel: string, task: (value: unknown) => void) =>
    ipcMain.handle(channel, (event, value: unknown) => {
      if (!fromTopbar(event)) return { ok: false, error: "Blocked request." };
      task(value);
      return { ok: true, value: undefined };
    });
  ipcMain.handle("shell:state", (event) =>
    fromTopbar(event)
      ? { ok: true, value: stateNow() }
      : { ok: false, error: "Blocked request." },
  );
  command("shell:select-tab", (tab) => {
    if (tab === "website" || tab === "vault") selectTab(tab);
  });
  command("shell:back", goBack);
  command("shell:forward", goForward);
  command("shell:reload", reload);
  command("shell:retry", reload);
  command("shell:set-menu-open", (open) => {
    if (typeof open !== "boolean") return;
    update({ menuOpen: open });
    if (!open) focusShown();
  });

  // Order from bottom to top: website, vault, top bar.
  window.contentView.addChildView(site);
  window.contentView.addChildView(vault);
  window.contentView.addChildView(topbar);
  // The content size can still change right after a resize event (maximizing at
  // a fractional display scale), so the layout is also done once more afterwards.
  let settle: ReturnType<typeof setTimeout> | undefined;
  const relayout = () => {
    layout();
    clearTimeout(settle);
    settle = setTimeout(layout, 120);
  };
  window.on("resize", relayout);
  window.on("maximize", relayout);
  window.on("unmaximize", relayout);
  window.on("restore", relayout);
  window.on("enter-full-screen", relayout);
  window.on("leave-full-screen", relayout);

  const views = [site, vault, topbar];
  window.on("closed", () => {
    clearTimeout(settle);
    // A BaseWindow does not close the pages of its views.
    for (const { webContents } of views) {
      if (!webContents.isDestroyed()) webContents.close();
    }
    ipcMain.removeAllListeners("site:gap");
    ipcMain.removeAllListeners("site:sidebar-click");
    for (const channel of ["state", "select-tab", "back", "forward", "reload", "retry", "set-menu-open"]) {
      ipcMain.removeHandler(`shell:${channel}`);
    }
  });

  layout();
  vault.setVisible(false);
  if (devUrl) {
    void vault.webContents.loadURL(devUrl);
    void topbar.webContents.loadURL(pages.topbar.url!);
  } else {
    void vault.webContents.loadFile(pages.vault.file);
    void topbar.webContents.loadFile(pages.topbar.file);
  }
  loadSite(SITE_URL);
  focusShown();

  return {
    window,
    isVault: (event: Sender) => isOwnPage(event.sender, event.senderFrame, vaultOrigin),
    isTopbar: fromTopbar,
    /** Only the top bar shows update progress. */
    sendToTopbar: (channel: string, payload: unknown) => {
      if (!topbar.webContents.isDestroyed()) topbar.webContents.send(channel, payload);
    },
    focus: () => {
      if (window.isMinimized()) window.restore();
      window.focus();
    },
  };
};

export type Shell = ReturnType<typeof createShell>;

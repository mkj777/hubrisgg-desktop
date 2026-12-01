import type { Session } from "electron";
import { pathToFileURL } from "node:url";
import { decideUrl, isSiteUrl, SITE_URL } from "./navigation.ts";

type Frame = { url: string } | null;
type Sender = { id: number; mainFrame: Frame };

/** Where one of the app's own pages lives. */
export type PageOrigin = {
  // The view's webContents id, or undefined while there is none.
  webContentsId: () => number | undefined;
  /** The built html file. */
  file: string;
  /** In development: the full URL of the page on the dev server. */
  devUrl?: string;
};

const indexPath = (pathname: string) => (pathname === "/index.html" ? "/" : pathname);

const samePage = (url: string, origin: PageOrigin) => {
  try {
    const actual = new URL(url);
    if (origin.devUrl) {
      const expected = new URL(origin.devUrl);
      return (
        actual.origin === expected.origin &&
        indexPath(actual.pathname) === indexPath(expected.pathname)
      );
    }
    return actual.protocol === "file:" && actual.pathname === pathToFileURL(origin.file).pathname;
  } catch {
    return false;
  }
};

const isMainFrame = (sender: Sender, senderFrame: Frame): senderFrame is { url: string } =>
  senderFrame !== null && senderFrame === sender.mainFrame;

// One check for every IPC entry point of an own page: the message must come
// from the top frame of that view, showing exactly that page. A null
// senderFrame (destroyed or navigated frame) is rejected.
export const isOwnPage = (sender: Sender, senderFrame: Frame, origin: PageOrigin): boolean => {
  if (!isMainFrame(sender, senderFrame)) return false;
  const id = origin.webContentsId();
  if (id === undefined || sender.id !== id) return false;
  return samePage(senderFrame.url, origin);
};

// The same for the website view: its top frame, on https://hubris.gg.
export const isSitePage = (
  sender: Sender,
  senderFrame: Frame,
  siteId: () => number | undefined,
): boolean => {
  if (!isMainFrame(sender, senderFrame)) return false;
  const id = siteId();
  return id !== undefined && sender.id === id && isSiteUrl(senderFrame.url);
};

/** The sidebar width the website reports: a finite number from 0 to 2000. */
export const parseGap = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 2000
    ? Math.round(value)
    : null;

export type SidebarClick = { slot: string; text: string; href: string | null };

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== "object" || value === null) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

const shortString = (value: unknown): value is string =>
  typeof value === "string" && value.length <= 200;

/** A small plain object with only short strings; anything else is dropped. */
export const parseSidebarClick = (value: unknown): SidebarClick | null => {
  if (!isPlainObject(value) || Object.keys(value).length > 3) return null;
  const { slot, text, href } = value;
  if (!shortString(slot) || !shortString(text)) return null;
  if (href !== null && !shortString(href)) return null;
  return { slot, text, href };
};

const STAYS_ON_VAULT = new Set(["sidebar-trigger", "sidebar-rail", "sidebar-inset", "sidebar-wrapper"]);

/**
 * Whether a click in the website's sidebar brings the website back. Folding the
 * sidebar and links that leave for another site (the Recommended list) do not.
 */
export const switchesToWebsite = (click: SidebarClick) => {
  if (STAYS_ON_VAULT.has(click.slot)) return false;
  if (click.href === null) return true;
  try {
    return decideUrl(new URL(click.href, SITE_URL).href) === "site";
  } catch {
    return false;
  }
};

// The app needs no web permission (camera, location, notifications, ...).
export const denyAllPermissions = (session: Session) => {
  session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  session.setPermissionCheckHandler(() => false);
  session.setDevicePermissionHandler(() => false);
};

/** Only the copy buttons of hubris.gg may write text to the clipboard. */
export const allowSitePermission = (permission: string, origin: string) =>
  permission === "clipboard-sanitized-write" && isSiteUrl(origin);

export const restrictSitePermissions = (session: Session) => {
  session.setPermissionRequestHandler((_contents, permission, callback, details) =>
    callback(allowSitePermission(permission, details.requestingUrl)),
  );
  session.setPermissionCheckHandler((_contents, permission, requestingOrigin) =>
    allowSitePermission(permission, requestingOrigin),
  );
  session.setDevicePermissionHandler(() => false);
};

import type { Session } from "electron";
import { pathToFileURL } from "node:url";

type Frame = { url: string } | null;
type Sender = { id: number; mainFrame: Frame };

export type RendererOrigin = {
  // The renderer window's webContents id, or undefined while there is none.
  webContentsId: () => number | undefined;
  indexFile: string;
  devUrl?: string;
};

const sameUrl = (url: string, expected: URL, devServer: boolean) => {
  try {
    const actual = new URL(url);
    return devServer
      ? actual.origin === expected.origin
      : actual.protocol === "file:" && actual.pathname === expected.pathname;
  } catch {
    return false;
  }
};

// One check for every IPC entry point: the message must come from the top frame
// of the app's own renderer window, showing our own page. A null senderFrame
// (destroyed or navigated frame) is rejected.
export const isOwnRenderer = (
  sender: Sender,
  senderFrame: Frame,
  origin: RendererOrigin,
): boolean => {
  if (!senderFrame || senderFrame !== sender.mainFrame) return false;
  const id = origin.webContentsId();
  if (id === undefined || sender.id !== id) return false;
  return origin.devUrl
    ? sameUrl(senderFrame.url, new URL(origin.devUrl), true)
    : sameUrl(senderFrame.url, pathToFileURL(origin.indexFile), false);
};

// The app needs no web permission (camera, location, notifications, ...).
export const denyAllPermissions = (session: Session) => {
  session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  session.setPermissionCheckHandler(() => false);
  session.setDevicePermissionHandler(() => false);
};

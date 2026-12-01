import { join } from "node:path";

// Version 0.1.0 was called "hubris.gg Vault" and kept the vault in this folder.
// The product is renamed, but the data stays where it is.
export const legacyDataFolder = "hubris.gg Vault";

// The folder to use as userData, or null to leave Electron's choice alone
// (an explicit --user-data-dir, which the tests rely on, always wins).
export const chooseUserData = (appData: string, hasUserDataSwitch: boolean): string | null =>
  hasUserDataSwitch ? null : join(appData, legacyDataFolder);

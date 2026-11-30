import { contextBridge, ipcRenderer } from "electron";
import type { VaultApi } from "../shared/types.ts";
import type { UpdatesApi, UpdateStatus } from "../shared/updates.ts";

const api: VaultApi = {
  list: () => ipcRenderer.invoke("vault:list"),
  create: (input) => ipcRenderer.invoke("vault:create", input),
  update: (id, input) => ipcRenderer.invoke("vault:update", id, input),
  remove: (id) => ipcRenderer.invoke("vault:remove", id),
  refresh: (id) => ipcRenderer.invoke("vault:refresh", id),
  copy: async (text, secret) => {
    await ipcRenderer.invoke("clipboard:copy", text, secret);
  },
};

contextBridge.exposeInMainWorld("vault", api);

const updates: UpdatesApi = {
  status: async () => (await ipcRenderer.invoke("updates:status")).value,
  checkNow: async () => {
    await ipcRenderer.invoke("updates:check");
  },
  onStatus: (listener) => {
    const forward = (_event: unknown, status: UpdateStatus) => listener(status);
    ipcRenderer.on("updates:changed", forward);
    return () => void ipcRenderer.removeListener("updates:changed", forward);
  },
};

contextBridge.exposeInMainWorld("updates", updates);

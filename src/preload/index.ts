import { contextBridge, ipcRenderer } from "electron";
import type { VaultApi } from "../shared/types.ts";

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

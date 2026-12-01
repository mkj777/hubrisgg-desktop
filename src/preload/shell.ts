import { contextBridge, ipcRenderer } from "electron";
import type { ShellApi, ShellState } from "../shared/shell.ts";
import type { UpdatesApi, UpdateStatus } from "../shared/updates.ts";

const shell: ShellApi = {
  state: async () => (await ipcRenderer.invoke("shell:state")).value,
  onState: (listener) => {
    const forward = (_event: unknown, state: ShellState) => listener(state);
    ipcRenderer.on("shell:state", forward);
    return () => void ipcRenderer.removeListener("shell:state", forward);
  },
  selectTab: async (tab) => void (await ipcRenderer.invoke("shell:select-tab", tab)),
  back: async () => void (await ipcRenderer.invoke("shell:back")),
  forward: async () => void (await ipcRenderer.invoke("shell:forward")),
  reload: async () => void (await ipcRenderer.invoke("shell:reload")),
  retry: async () => void (await ipcRenderer.invoke("shell:retry")),
  setMenuOpen: async (open) => void (await ipcRenderer.invoke("shell:set-menu-open", open)),
};

contextBridge.exposeInMainWorld("shell", shell);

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

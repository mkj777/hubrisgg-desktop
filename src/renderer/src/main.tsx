import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import type { VaultApi } from "../../shared/types.ts";
import type { UpdatesApi } from "../../shared/updates.ts";
import { App } from "./App.tsx";
import "./index.css";

declare global {
  interface Window {
    vault: VaultApi;
    updates: UpdatesApi;
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

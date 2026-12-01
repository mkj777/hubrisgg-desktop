import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import type { ShellApi } from "../../../shared/shell.ts";
import type { UpdatesApi } from "../../../shared/updates.ts";
import "../index.css";
import { ShellBar } from "./ShellBar.tsx";

declare global {
  interface Window {
    shell: ShellApi;
    updates: UpdatesApi;
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ShellBar />
  </StrictMode>,
);

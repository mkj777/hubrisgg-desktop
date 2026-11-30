import { useEffect, useState } from "react";
import { RefreshCw, Settings } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { UpdateStatus } from "../../../shared/updates.ts";

const useUpdateStatus = () => {
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  useEffect(() => {
    let changed = false;
    const stop = window.updates.onStatus((next) => {
      changed = true;
      setStatus(next);
    });
    // A change that arrives first is newer than this answer.
    void window.updates.status().then((next) => !changed && setStatus(next));
    return stop;
  }, []);
  return status;
};

const describe = (status: UpdateStatus) => {
  switch (status.state) {
    case "unsupported":
      return "Updates only work in the installed app.";
    case "checking":
      return "Checking...";
    case "upToDate":
      return "You're up to date.";
    case "downloading":
      return `Downloading ${status.next}, ${status.percent}%`;
    case "ready":
      return `Version ${status.next} is ready.`;
    case "restarting":
      return "Restarting...";
    case "failed":
      return "Update failed. Try again later.";
    case "idle":
      return null;
  }
};

export function SettingsMenu() {
  const status = useUpdateStatus();
  const busy =
    status?.state === "checking" ||
    status?.state === "downloading" ||
    status?.state === "restarting";
  const line = status && describe(status);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="icon" aria-label="Settings" title="Settings">
          <Settings />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuLabel className="tabular-nums">Version {status?.version}</DropdownMenuLabel>
        <DropdownMenuItem
          disabled={!status || busy || status.state === "unsupported"}
          // The menu stays open, so the progress can be followed.
          onSelect={(event) => {
            event.preventDefault();
            void window.updates.checkNow();
          }}
        >
          <RefreshCw className={cn(busy && "animate-spin")} />
          {status?.state === "ready" ? "Restart to update" : "Check for updates"}
        </DropdownMenuItem>
        <p
          role="status"
          title={status?.state === "failed" ? status.error : undefined}
          className={cn(
            "px-1.5 text-xs text-muted-foreground tabular-nums empty:hidden",
            line && "py-1",
            status?.state === "failed" && "text-destructive",
          )}
        >
          {line}
        </p>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

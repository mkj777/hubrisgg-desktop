import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, RotateCw } from "lucide-react";

import { SettingsMenu } from "@/components/SettingsMenu";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ShellState, Tab } from "../../../shared/shell.ts";

const TABS: { tab: Tab; label: string }[] = [
  { tab: "website", label: "Website" },
  { tab: "vault", label: "Vault" },
];

const useShellState = () => {
  const [state, setState] = useState<ShellState | null>(null);
  useEffect(() => {
    let changed = false;
    const stop = window.shell.onState((next) => {
      changed = true;
      setState(next);
    });
    // A change that arrives first is newer than this answer.
    void window.shell.state().then((next) => !changed && setState(next));
    return stop;
  }, []);
  return state;
};

export function ShellBar() {
  const state = useShellState();
  if (!state) return null;
  const showsError = state.siteFailed && state.tab === "website";

  return (
    <div className="relative h-full select-none">
      {/* The bar is one surface with the website's sidebar. The right end is
          left free for the window buttons that Windows draws on top. */}
      <header className="app-drag flex h-11 items-center gap-1 bg-sidebar pr-36 pl-2">
        <div className="app-no-drag flex items-center">
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground"
            aria-label="Back"
            title="Back"
            disabled={!state.canGoBack}
            onClick={() => void window.shell.back()}
          >
            <ArrowLeft />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground"
            aria-label="Forward"
            title="Forward"
            disabled={!state.canGoForward}
            onClick={() => void window.shell.forward()}
          >
            <ArrowRight />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground"
            aria-label="Reload"
            title="Reload"
            onClick={() => void window.shell.reload()}
          >
            <RotateCw className={cn(state.loading && "animate-spin")} />
          </Button>
        </div>
        <nav className="app-no-drag ml-2 flex items-center gap-1" aria-label="View">
          {TABS.map(({ tab, label }) => {
            const active = state.tab === tab;
            return (
              <button
                key={tab}
                type="button"
                aria-pressed={active}
                onClick={() => void window.shell.selectTab(tab)}
                className={cn(
                  "h-7 rounded-md px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-muted-foreground hover:bg-sidebar-accent/50 hover:text-foreground",
                )}
              >
                {label}
              </button>
            );
          })}
        </nav>
        <div className="flex-1" />
        <div className="app-no-drag">
          <SettingsMenu />
        </div>
      </header>
      {showsError && (
        <div
          role="alert"
          className="absolute inset-x-0 top-11 bottom-0 flex flex-col items-center justify-center gap-3 bg-background px-6 text-center"
        >
          <p className="text-base font-semibold">Cannot reach hubris.gg</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Check your internet connection and try again. The vault works without it.
          </p>
          <Button variant="outline" onClick={() => void window.shell.retry()}>
            Try again
          </Button>
        </div>
      )}
    </div>
  );
}

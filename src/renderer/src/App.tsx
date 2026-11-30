import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Plus, RefreshCw, X } from "lucide-react";

import logo from "@/assets/logo.svg";
import { AccountDetail } from "@/components/AccountDetail";
import { AccountForm } from "@/components/AccountForm";
import { AccountList } from "@/components/AccountList";
import { Notices, type Notice } from "@/components/Notices";
import { SettingsMenu } from "@/components/SettingsMenu";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { longDate, shortAge } from "@/lib/format";
import { cn } from "@/lib/utils";
import { groupAccounts } from "../../shared/groups.ts";
import { lookupKey } from "../../shared/riotId.ts";
import { DEFAULT_DIRECTION, sortAccounts, type SortKey } from "../../shared/sort.ts";
import { hasPlayerData, type Account, type AccountInput, type Result } from "../../shared/types.ts";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "rank", label: "Rank" },
  { key: "level", label: "Level" },
  { key: "name", label: "Name" },
  { key: "added", label: "Added" },
];

const EMPTY_INPUT: AccountInput = {
  username: "",
  password: "",
  region: "euw1",
  riotId: "",
  email: "",
  notes: "",
  skinIds: [],
  banned: false,
};

type Progress = { id: string; index: number; total: number };

const LAST_UPDATE_ALL_KEY = "vault:last-update-all";

/** Renders again every 30 seconds, so the shown ages stay right. */
const useTick = () => {
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick((tick) => tick + 1), 30_000);
    return () => clearInterval(timer);
  }, []);
};

export function App() {
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<"view" | "create" | "edit">("view");
  const [sort, setSort] = useState({ key: "rank" as SortKey, direction: DEFAULT_DIRECTION.rank });
  const [notices, setNotices] = useState<Notice[]>([]);
  const noticeId = useRef(0);
  // The update that runs last. New ones wait for it, so only one runs at a time.
  const updateQueue = useRef<Promise<unknown>>(Promise.resolve());
  const [progress, setProgress] = useState<Progress | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  // Kept apart from `errors`, so other actions do not hide a failed update.
  const [updateErrors, setUpdateErrors] = useState<string[]>([]);

  const [lastUpdateAll, setLastUpdateAll] = useState(() =>
    localStorage.getItem(LAST_UPDATE_ALL_KEY),
  );
  useTick();

  useEffect(() => {
    void window.vault.list().then((result) => {
      if (!result.ok) return setLoadError(result.error);
      setAccounts(result.value);
      // Pin the selection, so an update or a new sort order never swaps the shown account.
      const sortedAtStart = sortAccounts(result.value, "rank", DEFAULT_DIRECTION.rank);
      setSelectedId(groupAccounts(sortedAtStart)[0]?.accounts[0]?.id ?? null);
    });
  }, []);

  if (loadError) {
    return (
      <main className="flex h-full items-center justify-center p-8">
        <div className="app-drag fixed inset-x-0 top-0 h-12" />
        <p role="alert" className="max-w-lg text-sm text-destructive select-text">
          {loadError}
        </p>
      </main>
    );
  }
  if (!accounts) return null;

  const groups = groupAccounts(sortAccounts(accounts, sort.key, sort.direction));
  // The order on screen, which "Update all" and the selection follow.
  const sorted = groups.flatMap((group) => group.accounts);
  const selected = accounts.find((account) => account.id === selectedId) ?? null;

  const put = (next: Account) =>
    setAccounts((current) => {
      const list = current ?? [];
      return list.some((item) => item.id === next.id)
        ? list.map((item) => (item.id === next.id ? next : item))
        : [...list, next];
    });

  /** Applies a saved account, or shows why it was not saved. */
  const apply = (result: Result<Account>) => {
    if (!result.ok) {
      setErrors([result.error]);
      return false;
    }
    setErrors([]);
    put(result.value);
    return true;
  };

  const enqueue = <T,>(task: () => Promise<T>) => {
    const result = updateQueue.current.then(task);
    updateQueue.current = result.catch(() => {});
    return result;
  };

  /** The account as stored now, if there is still something to load for it. */
  const loadable = async (id: string) => {
    const result = await window.vault.list();
    const account = result.ok ? result.value.find((item) => item.id === id) : undefined;
    return account?.riotId && hasPlayerData(account.region) ? account : undefined;
  };

  /** Whether the account still points to the same player as when its load began. */
  const unchanged = async (before: Account) => {
    const account = await loadable(before.id);
    return account && lookupKey(account) === lookupKey(before) ? account : undefined;
  };

  /**
   * A new account, or one with a changed Riot ID or region, is loaded right away.
   * Problems pop up as a notice.
   */
  const loadNow = (saved: Account) =>
    enqueue(async () => {
      const { id } = saved;
      // After a delete or another change while waiting, there is nothing to do:
      // a change queues its own load.
      if (!(await unchanged(saved))) return;
      setProgress({ id, index: 1, total: 1 });
      const result = await window.vault.refresh(id);
      setProgress(null);
      if (result.ok) return put(result.value);
      const account = await unchanged(saved);
      if (!account) return;
      noticeId.current += 1;
      const notice = { id: noticeId.current, title: account.riotId, message: result.error };
      setNotices((current) => [...current, notice]);
    });

  /**
   * One account at a time, because of the hubris.gg and Riot API limits.
   * True when something was updated and no rate limit stopped the run early.
   */
  const runUpdate = async (targets: Account[]) => {
    setUpdateErrors([]);
    const failed: string[] = [];
    let updated = 0;
    let stopped = false;
    for (const [index, account] of targets.entries()) {
      setProgress({ id: account.id, index: index + 1, total: targets.length });
      const result = await window.vault.refresh(account.id);
      if (result.ok) {
        put(result.value);
        updated += 1;
        continue;
      }
      // An error for a Riot ID that was edited meanwhile no longer applies.
      const outdated = !result.rateLimited && !(await unchanged(account));
      if (outdated) continue;
      failed.push(`${account.riotId}: ${result.error}`);
      setUpdateErrors([...failed]);
      if (result.rateLimited) {
        stopped = true;
        break;
      }
    }
    setProgress(null);
    return updated > 0 && !stopped;
  };
  const update = (targets: Account[]) => enqueue(() => runUpdate(targets));

  const updateAll = async (targets: Account[]) => {
    if (!(await update(targets))) return;
    const now = new Date().toISOString();
    localStorage.setItem(LAST_UPDATE_ALL_KEY, now);
    setLastUpdateAll(now);
  };

  const updatable = sorted.filter(
    (account) => account.riotId && hasPlayerData(account.region),
  );
  const shownErrors = [...errors, ...updateErrors];

  return (
    <div className="flex h-full select-none">
      <aside className="flex w-80 shrink-0 flex-col border-r bg-sidebar">
        <div className="app-drag flex h-12 shrink-0 items-center gap-2 px-4">
          <img src={logo} alt="hubris.gg" className="h-5" />
          <span className="text-sm font-semibold text-muted-foreground">Vault</span>
        </div>
        <div className="flex gap-1.5 px-4 py-2">
          <Button
            variant="outline"
            className="flex-1 px-2 text-xs"
            onClick={() => {
              setErrors([]);
              setMode("create");
            }}
          >
            <Plus /> Add account
          </Button>
          <Button
            variant="outline"
            className="flex-1 px-2 text-xs"
            disabled={progress !== null || updatable.length === 0}
            onClick={() => void updateAll(updatable)}
            title={lastUpdateAll ? `Last updated all ${longDate(lastUpdateAll)}` : undefined}
          >
            <RefreshCw className={cn(progress && "animate-spin")} /> Update all
            {!progress && lastUpdateAll && (
              <span className="text-muted-foreground">{shortAge(lastUpdateAll)}</span>
            )}
          </Button>
          <SettingsMenu />
        </div>
        <div className="flex items-center gap-1 px-4 pb-1" role="group" aria-label="Sort by">
          {SORTS.map(({ key, label }) => {
            const active = sort.key === key;
            const Arrow = sort.direction === "asc" ? ArrowUp : ArrowDown;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                aria-label={
                  active
                    ? `${label}, ${sort.direction === "asc" ? "ascending" : "descending"}`
                    : label
                }
                // A second click on the active sort turns it around.
                onClick={() =>
                  setSort({
                    key,
                    direction: !active
                      ? DEFAULT_DIRECTION[key]
                      : sort.direction === "asc"
                        ? "desc"
                        : "asc",
                  })
                }
                className={cn(
                  "flex items-center gap-1 rounded-md px-3 py-1 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  active ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
                {active && <Arrow className="size-3.5" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
        <AccountList
          groups={groups}
          selectedId={mode === "create" ? null : (selected?.id ?? null)}
          busyId={progress?.id ?? null}
          onSelect={(id) => {
            setErrors([]);
            setSelectedId(id);
            setMode("view");
          }}
        />
        {progress && progress.total > 1 && (
          <p role="status" className="border-t px-4 py-2 text-xs text-muted-foreground tabular-nums">
            Updating {progress.index} of {progress.total}
          </p>
        )}
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        {/* The rest of the top bar; the window buttons sit at its right end. */}
        <div className="app-drag h-12 shrink-0" />
        {shownErrors.length > 0 && (
          <div role="alert" className="flex items-start gap-2 border-b px-6 py-2">
            <ul className="max-h-24 min-w-0 flex-1 overflow-y-auto text-sm text-destructive select-text">
              {shownErrors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Dismiss"
              onClick={() => {
                setErrors([]);
                setUpdateErrors([]);
              }}
            >
              <X />
            </Button>
          </div>
        )}
        <ScrollArea className="min-h-0 flex-1" viewportClassName="[&>div]:!block">
          <div className="mx-auto max-w-[52rem] px-6 pt-2 pb-8">
            {mode === "create" ? (
              <AccountForm
                title="Add account"
                initial={EMPTY_INPUT}
                takenUsernames={accounts.map((account) => account.username)}
                onCancel={() => setMode("view")}
                onSave={async (input) => {
                  const result = await window.vault.create(input);
                  if (!apply(result) || !result.ok) return false;
                  setSelectedId(result.value.id);
                  setMode("view");
                  void loadNow(result.value);
                  return true;
                }}
              />
            ) : !selected ? (
              <p className="text-sm text-muted-foreground">
                No accounts yet. Add your first account to start.
              </p>
            ) : mode === "edit" ? (
              <AccountForm
                key={selected.id}
                title="Edit account"
                initial={selected}
                onCancel={() => setMode("view")}
                onSave={async (input, opened) => {
                  // Only what was edited goes on top of the latest data. An update that
                  // finished while the form was open may have renamed the Riot ID.
                  const edited = Object.fromEntries(
                    Object.entries(input).filter(
                      ([key, value]) => value !== opened[key as keyof AccountInput],
                    ),
                  );
                  const result = await window.vault.update(selected.id, { ...selected, ...edited });
                  if (!apply(result) || !result.ok) return false;
                  setMode("view");
                  if (lookupKey(result.value) !== lookupKey(selected)) void loadNow(result.value);
                  return true;
                }}
              />
            ) : (
              <AccountDetail
                key={selected.id}
                account={selected}
                busy={progress !== null}
                updating={progress?.id === selected.id}
                onUpdate={() => void update([selected])}
                onEdit={() => {
                  setSelectedId(selected.id);
                  setMode("edit");
                }}
                onSaveSkins={async (skinIds) =>
                  apply(await window.vault.update(selected.id, { ...selected, skinIds }))
                }
                onRemove={async () => {
                  const result = await window.vault.remove(selected.id);
                  if (!result.ok) {
                    setErrors([result.error]);
                    return;
                  }
                  setAccounts((current) => (current ?? []).filter((item) => item.id !== selected.id));
                  setSelectedId(sorted.find((item) => item.id !== selected.id)?.id ?? null);
                }}
              />
            )}
          </div>
        </ScrollArea>
      </main>
      <Notices
        notices={notices}
        onDismiss={(id) => setNotices((current) => current.filter((item) => item.id !== id))}
      />
    </div>
  );
}

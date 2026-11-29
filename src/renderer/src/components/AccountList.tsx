import { UserRound } from "lucide-react";

import { ScrollArea } from "@/components/ui/scroll-area";
import { GameIcon } from "@/components/GameIcon";
import { useProfileIconUrl } from "@/lib/gameData";
import { rankEmblem, rankTitle, shortAge } from "@/lib/format";
import { getRankTone } from "@/lib/ranks";
import { cn } from "@/lib/utils";
import { displayName, shownSoloRank } from "../../../shared/sort.ts";
import type { Account } from "../../../shared/types.ts";

export function ProfileIcon({ iconId, className }: { iconId?: number | null; className?: string }) {
  const url = useProfileIconUrl(iconId);
  if (url) {
    return <GameIcon src={url} alt="" className={cn("rounded-full", className)} />;
  }
  return (
    <div className={cn("flex shrink-0 items-center justify-center rounded-full bg-muted/40", className)}>
      <UserRound className="size-4 text-muted-foreground" aria-hidden="true" />
    </div>
  );
}

function AccountRow({
  account,
  selected,
  busy,
  onSelect,
}: {
  account: Account;
  selected: boolean;
  busy: boolean;
  onSelect: () => void;
}) {
  const { profile } = account;
  const shown = shownSoloRank(profile);
  const emblem = shown ? rankEmblem(shown.rank.tier) : null;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={selected}
      className={cn(
        "flex w-full items-center gap-3 rounded-md px-2 py-2 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        selected ? "bg-secondary" : "hover:bg-foreground/[0.025]",
      )}
    >
      <ProfileIcon iconId={profile?.iconId} className="size-10" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{displayName(account)}</span>
        <span className="flex items-center gap-1.5 text-xs whitespace-nowrap tabular-nums">
          <span className="shrink-0 text-muted-foreground">{account.region.toUpperCase()}</span>
          {profile?.level != null && <span className="shrink-0 text-muted-foreground">Lv {profile.level}</span>}
          {busy ? (
            <span className="animate-pulse text-muted-foreground">Updating</span>
          ) : shown ? (
            <span className="truncate font-medium" style={{ color: getRankTone(shown.rank) }}>
              {rankTitle(shown.rank)}
            </span>
          ) : (
            <span className="truncate text-[#7a7a7a]">
              {profile ? "Unranked" : account.riotId ? "Rank unavailable" : "No Riot ID"}
            </span>
          )}
        </span>
        {!busy && shown && shown.kind !== "current" && (
          <span className="block text-[10px] text-[#7a7a7a]">
            {shown.kind === "season"
              ? `Season ${shown.season.season}`
              : `Last seen ${shortAge(shown.rank.seenAt)} ago`}
          </span>
        )}
      </span>
      {emblem && (
        <img
          src={emblem}
          alt=""
          className={cn(
            "size-9 shrink-0 object-contain",
            shown?.kind !== "current" && "opacity-40 grayscale",
          )}
        />
      )}
    </button>
  );
}

export function AccountList({
  accounts,
  selectedId,
  busyId,
  onSelect,
}: {
  accounts: Account[];
  selectedId: string | null;
  busyId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <ScrollArea className="min-h-0 flex-1" viewportClassName="[&>div]:!block">
      <ul className="flex flex-col gap-1 p-2">
        {accounts.map((account) => (
          <li key={account.id}>
            <AccountRow
              account={account}
              selected={account.id === selectedId}
              busy={account.id === busyId}
              onSelect={() => onSelect(account.id)}
            />
          </li>
        ))}
      </ul>
    </ScrollArea>
  );
}

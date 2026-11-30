import { UserRound } from "lucide-react";

import { ScrollArea } from "@/components/ui/scroll-area";
import { GameIcon } from "@/components/GameIcon";
import { useProfileIconUrl } from "@/lib/gameData";
import { rankEmblem, rankTitle, shortAge } from "@/lib/format";
import { getRankTone } from "@/lib/ranks";
import { cn } from "@/lib/utils";
import type { AccountGroup } from "../../../shared/groups.ts";
import { parseRiotId } from "../../../shared/riotId.ts";
import { displayName, shownSoloRank } from "../../../shared/sort.ts";
import { hasPlayerData, type Account } from "../../../shared/types.ts";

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

/** The account's name, with the tag of a Riot ID in a muted colour. */
function RowName({ account }: { account: Account }) {
  const { profile } = account;
  const riotId = profile
    ? { name: profile.gameName, tag: profile.tagLine }
    : parseRiotId(account.riotId);
  // Only a username is left without a Riot ID, and a "#" in it is not a tag.
  if (!riotId) return displayName(account);
  return (
    <>
      {riotId.name}
      <span className="text-[#7a7a7a]">#{riotId.tag}</span>
    </>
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
  // The unranked emblem only once data is loaded; an unknown state stays empty.
  const emblem = profile ? rankEmblem(shown?.rank.tier ?? "unranked") : null;
  const pastRank = shown !== null && shown.kind !== "current";
  // A banned row turns pale and grey; only its "Banned" label keeps its colour.
  const pale = account.banned === true && "opacity-40 grayscale";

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
      <ProfileIcon iconId={profile?.iconId} className={cn("size-10", pale)} />
      <span className="min-w-0 flex-1">
        <span className={cn("block truncate text-sm font-semibold", pale)}>
          <RowName account={account} />
        </span>
        <span
          className={cn("flex items-center gap-1.5 text-xs whitespace-nowrap tabular-nums", pale)}
        >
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
              {profile
                ? "Unranked"
                : !hasPlayerData(account.region)
                  ? "No player data"
                  : account.riotId
                    ? "Rank unavailable"
                    : "No Riot ID"}
            </span>
          )}
        </span>
        {(account.banned || (!busy && shown && shown.kind !== "current")) && (
          <span className="flex gap-1.5 text-[10px]">
            {account.banned && <span className="font-semibold text-destructive">Banned</span>}
            {!busy && shown && shown.kind !== "current" && (
              <span className={cn("text-[#7a7a7a]", pale)}>
                {shown.kind === "season"
                  ? `Season ${shown.season.season}`
                  : `Last seen ${shortAge(shown.rank.seenAt)} ago`}
              </span>
            )}
          </span>
        )}
      </span>
      {emblem && (
        <img
          src={emblem}
          alt=""
          className={cn(
            "size-9 shrink-0 object-contain",
            (pastRank || pale) && "opacity-40 grayscale",
          )}
        />
      )}
    </button>
  );
}

export function AccountList({
  groups,
  selectedId,
  busyId,
  onSelect,
}: {
  groups: AccountGroup[];
  selectedId: string | null;
  busyId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <ScrollArea className="min-h-0 flex-1" viewportClassName="[&>div]:!block">
      <div className="flex flex-col gap-2 p-2">
        {groups.map((group) => (
          <section key={group.key} aria-labelledby={`group-${group.key}`}>
            {/* The group label of the hubris.gg design system, with a divider line. */}
            <h2
              id={`group-${group.key}`}
              className="flex items-center gap-2 px-2 py-1 text-[10px] font-semibold tracking-widest text-muted-foreground/60 uppercase"
            >
              {group.label}
              <span aria-hidden="true" className="h-px flex-1 bg-border" />
            </h2>
            <ul className="flex flex-col gap-1">
              {group.accounts.map((account) => (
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
          </section>
        ))}
      </div>
    </ScrollArea>
  );
}

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, Copy, Eye, EyeOff, Pencil, RefreshCw, Trash2 } from "lucide-react";

import { ProfileIcon } from "@/components/AccountList";
import { SkinCard } from "@/components/SkinCard";
import { SkinPicker } from "@/components/SkinPicker";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useSkins } from "@/lib/gameData";
import { longDate, rankEmblem, rankTitle, shortAge } from "@/lib/format";
import { getRankTone } from "@/lib/ranks";
import { cn } from "@/lib/utils";
import { parseRiotId } from "../../../shared/riotId.ts";
import { displayName, shownSoloRank, type ShownRank } from "../../../shared/sort.ts";
import {
  hasPlayerData,
  type Account,
  type RankSnapshot,
  type SeasonRank,
} from "../../../shared/types.ts";

/** A click anywhere on the row copies the value. */
function Credential({ label, value, secret }: { label: string; value: string; secret?: boolean }) {
  const [visible, setVisible] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);
  const copyLabel = copied ? "Copied" : `Copy ${label.toLowerCase()}`;

  return (
    <div className="relative flex h-10 items-center gap-2 px-3 transition-colors hover:bg-foreground/[0.025]">
      <dt className="w-20 shrink-0 text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0 flex-1 truncate text-sm font-semibold">
        {secret && !visible ? "••••••••••" : value}
      </dd>
      {/* Covers the whole row. Buttons cannot be nested, so the eye sits above it. */}
      <button
        type="button"
        aria-label={copyLabel}
        title={copyLabel}
        className="absolute inset-0 cursor-pointer rounded-[inherit] outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
        onClick={async () => {
          await window.vault.copy(value, secret === true);
          setCopied(true);
        }}
      />
      {secret && (
        <Button
          variant="ghost"
          size="icon-sm"
          className="relative"
          aria-label={visible ? "Hide password" : "Show password"}
          title={visible ? "Hide password" : "Show password"}
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </Button>
      )}
      <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center">
        {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
      </span>
    </div>
  );
}

const lpLabel = (lp: number | null) => (lp === null ? "" : `${lp} LP`);

function RankCard({
  queue,
  shown,
  note,
}: {
  queue: string;
  shown: ShownRank | null;
  note?: string;
}) {
  const emblem = rankEmblem(shown?.rank.tier ?? "unranked");
  const dimmed = shown !== null && shown.kind !== "current";
  return (
    <div className="flex items-center gap-3 rounded-lg border p-4">
      {emblem && (
        <img
          src={emblem}
          alt=""
          className={cn("size-20 shrink-0 object-contain", dimmed && "opacity-40 grayscale")}
        />
      )}
      <div className="min-w-0">
        <p className="text-[10px] tracking-wider text-muted-foreground uppercase">{queue}</p>
        {shown ? (
          <>
            <p className="text-lg font-semibold">{rankTitle(shown.rank)}</p>
            <p
              className="text-sm font-semibold tabular-nums"
              style={{ color: getRankTone(shown.rank) }}
            >
              {lpLabel(shown.rank.lp)}
            </p>
            {shown.kind === "season" ? (
              <SeasonDetails season={shown.season} />
            ) : (
              <WinLoss rank={shown.rank} />
            )}
            {shown.kind === "lastSeen" && (
              <p className="text-xs text-[#7a7a7a]" title={longDate(shown.rank.seenAt)}>
                Last seen {shortAge(shown.rank.seenAt)} ago
              </p>
            )}
          </>
        ) : (
          <p className="text-base text-[#7a7a7a]">Unranked</p>
        )}
        {note && <p className="text-xs text-[#7a7a7a]">{note}</p>}
      </div>
    </div>
  );
}

function WinLoss({ rank }: { rank: RankSnapshot }) {
  const games = rank.wins + rank.losses;
  return (
    <p className="text-xs tabular-nums">
      <span className="font-semibold text-[#376C43]">{rank.wins}</span>{" "}
      <span className="font-semibold text-[#8F3E3E]">{rank.losses}</span>{" "}
      <span className="text-[#7a7a7a]">
        {games > 0 ? `${Math.round((rank.wins / games) * 100)}%` : "--"}
      </span>
    </p>
  );
}

/** The season's end rank is the main one; the peak sits below it. */
function SeasonDetails({ season }: { season: SeasonRank }) {
  const { end, peak } = season;
  return (
    <>
      <p className="text-xs text-[#7a7a7a]">
        Season {season.season}
        {end ? "" : " peak"}, from op.gg
      </p>
      {end && peak && (
        <p className="text-xs text-[#7a7a7a] tabular-nums">
          Peak {rankTitle(peak)} {lpLabel(peak.lp)}
        </p>
      )}
    </>
  );
}

function Skins({ account, onEdit }: { account: Account; onEdit: () => void }) {
  const { data: skins, failed } = useSkins();
  const owned = new Set(account.skinIds);
  const shown = (skins ?? []).filter((skin) => owned.has(skin.id));

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">
          Skins <span className="text-[#7a7a7a] tabular-nums">{account.skinIds.length}</span>
        </h2>
        <Button variant="outline" size="sm" onClick={onEdit}>
          <Pencil /> Edit skins
        </Button>
      </div>
      {account.skinIds.length === 0 ? (
        <p className="text-sm text-muted-foreground">No skins selected.</p>
      ) : failed ? (
        <p className="text-sm text-muted-foreground">Skins unavailable</p>
      ) : !skins ? (
        <p className="text-sm text-muted-foreground">Loading skins...</p>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-3">
          {shown.map((skin) => (
            <SkinCard key={skin.id} skin={skin} />
          ))}
        </div>
      )}
    </section>
  );
}

export function AccountDetail({
  account,
  busy,
  updating,
  onUpdate,
  onEdit,
  onSaveSkins,
  onRemove,
}: {
  account: Account;
  /** Any update is running, so no second one can start. */
  busy: boolean;
  /** This account is the one being updated. */
  updating: boolean;
  onUpdate: () => void;
  onEdit: () => void;
  onSaveSkins: (ids: string[]) => Promise<boolean>;
  onRemove: () => void;
}) {
  const [dialog, setDialog] = useState<"skins" | "remove" | null>(null);
  // The dialogs have no Radix trigger, so focus is returned by hand.
  const opener = useRef<HTMLElement | null>(null);
  const openDialog = (next: "skins" | "remove") => {
    opener.current = document.activeElement as HTMLElement | null;
    setDialog(next);
  };
  const restoreFocus = (event: Event) => {
    event.preventDefault();
    opener.current?.focus();
  };
  const { profile } = account;
  const riotId = parseRiotId(account.riotId);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center gap-4">
        <ProfileIcon iconId={profile?.iconId} className="size-18" />
        {/* The minimum width makes the buttons wrap instead of squeezing the name. */}
        <div className="min-w-64 flex-1">
          <p className="text-[10px] tracking-wider text-muted-foreground uppercase">
            {account.region}
          </p>
          <h1 className="flex items-baseline gap-2 text-2xl font-semibold">
            <span className="truncate">{profile?.gameName ?? riotId?.name ?? account.username}</span>
            {(profile || riotId) && (
              <span className="text-lg text-[#7a7a7a]">#{profile?.tagLine ?? riotId?.tag}</span>
            )}
          </h1>
          {profile?.level != null && (
            <span className="rounded-md border bg-muted/30 px-1.5 py-0.5 text-[10px] text-[#7a7a7a] uppercase tabular-nums">
              Lv {profile.level}
            </span>
          )}
        </div>
        <div className="flex gap-2">
          {riotId && hasPlayerData(account.region) && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={onUpdate}
              title={profile ? `Updated ${longDate(profile.fetchedAt)}` : "Not loaded yet"}
            >
              <RefreshCw className={cn(updating && "animate-spin")} />
              {updating ? "Updating" : "Update"}
              {!updating && profile && (
                <span className="text-muted-foreground">{shortAge(profile.fetchedAt)}</span>
              )}
            </Button>
          )}
          {profile && (
            <Button variant="outline" asChild>
              <a
                href={`https://hubris.gg/profile/${account.region}/${encodeURIComponent(profile.gameName)}/${encodeURIComponent(profile.tagLine)}`}
                target="_blank"
                rel="noreferrer"
              >
                hubris.gg <ArrowUpRight />
              </a>
            </Button>
          )}
          <Button variant="outline" size="icon" aria-label="Edit account" title="Edit account" onClick={onEdit}>
            <Pencil />
          </Button>
          <Button
            variant="destructive"
            size="icon"
            aria-label="Delete account"
            title="Delete account"
            onClick={() => openDialog("remove")}
          >
            <Trash2 />
          </Button>
        </div>
      </header>

      {profile && (
        <div className="grid grid-cols-2 gap-4">
          <RankCard
            queue="Solo/Duo"
            shown={shownSoloRank(profile)}
            note={profile.lastSeasonFailed ? "Last season unavailable" : undefined}
          />
          <RankCard
            queue="Flex"
            shown={
              profile.flex && {
                kind: profile.flex.current ? "current" : "lastSeen",
                rank: profile.flex,
              }
            }
          />
        </div>
      )}

      <dl className="divide-y rounded-lg border">
        <Credential label="Username" value={account.username} />
        <Credential label="Password" value={account.password} secret />
        {account.email && <Credential label="Email" value={account.email} />}
      </dl>

      {account.notes && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold">Notes</h2>
          <p className="text-sm whitespace-pre-wrap text-muted-foreground select-text">
            {account.notes}
          </p>
        </section>
      )}

      <Skins account={account} onEdit={() => openDialog("skins")} />

      <Dialog open={dialog !== null} onOpenChange={(open) => !open && setDialog(null)}>
        {dialog === "skins" && (
          <SkinPicker
            onCloseAutoFocus={restoreFocus}
            initialIds={account.skinIds}
            onCancel={() => setDialog(null)}
            onSave={async (ids) => {
              const saved = await onSaveSkins(ids);
              if (saved) setDialog(null);
              return saved;
            }}
          />
        )}
        {dialog === "remove" && (
          <DialogContent onCloseAutoFocus={restoreFocus}>
            <DialogTitle>Delete account?</DialogTitle>
            <DialogDescription>
              {displayName(account)} and its password are removed from the vault.
            </DialogDescription>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDialog(null)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  setDialog(null);
                  onRemove();
                }}
              >
                Delete
              </Button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}

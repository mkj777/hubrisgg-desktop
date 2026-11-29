import type { SeasonTier } from "../../../shared/types.ts";
import { formatRankLabel, isApexTier } from "./ranks.ts";

/** Short age without "ago", as on the hubris.gg Update button: now, 12m, 3h, 5d. */
export const shortAge = (iso: string, now = Date.now()) => {
  const minutes = Math.floor((now - Date.parse(iso)) / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}h`;
  return `${Math.floor(minutes / (24 * 60))}d`;
};

export const longDate = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

const emblems = import.meta.glob<string>("../assets/rank-emblems/*.png", {
  eager: true,
  import: "default",
});

export const rankEmblem = (tier: string) =>
  emblems[`../assets/rank-emblems/${tier.toLowerCase()}.png`] ?? null;

/** "Gold II", apex tiers without the division. */
export const rankTitle = (rank: Pick<SeasonTier, "tier" | "division">) =>
  formatRankLabel({ tier: rank.tier, rank: isApexTier(rank.tier) ? null : rank.division });

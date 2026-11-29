import type { Account, RankSnapshot } from "./types.ts";

const TIERS = [
  "IRON", "BRONZE", "SILVER", "GOLD", "PLATINUM",
  "EMERALD", "DIAMOND", "MASTER", "GRANDMASTER", "CHALLENGER",
];
const DIVISIONS = ["IV", "III", "II", "I"];

export type SortKey = "level" | "rank" | "name";

/** Higher is better, -1 without a rank. Tier beats division, division beats LP. */
export const rankScore = (rank: RankSnapshot | null | undefined) => {
  const tier = rank ? TIERS.indexOf(rank.tier.toUpperCase()) : -1;
  if (!rank || tier < 0) return -1;
  const division = Math.max(0, DIVISIONS.indexOf(rank.division.toUpperCase()));
  return tier * 1_000_000 + division * 100_000 + rank.lp;
};

export const displayName = (account: Account) =>
  account.profile
    ? `${account.profile.gameName}#${account.profile.tagLine}`
    : account.riotId || account.username;

const level = (account: Account) => account.profile?.level ?? -1;

const byName = (a: Account, b: Account) => displayName(a).localeCompare(displayName(b));
const byLevel = (a: Account, b: Account) => level(b) - level(a);
const byRank = (a: Account, b: Account) =>
  rankScore(b.profile?.solo) - rankScore(a.profile?.solo);

const COMPARE: Record<SortKey, (a: Account, b: Account) => number> = {
  level: (a, b) => byLevel(a, b) || byRank(a, b) || byName(a, b),
  rank: (a, b) => byRank(a, b) || byLevel(a, b) || byName(a, b),
  name: byName,
};

/**
 * Level and rank sort descending, so accounts without data end up last.
 * Rank means Solo/Duo; a last seen rank counts with its stored value.
 */
export const sortAccounts = (accounts: Account[], key: SortKey) =>
  [...accounts].sort(COMPARE[key]);

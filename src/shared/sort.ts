import type { Account, Profile, RankSnapshot, SeasonRank, SeasonTier } from "./types.ts";

export const TIERS = [
  "IRON", "BRONZE", "SILVER", "GOLD", "PLATINUM",
  "EMERALD", "DIAMOND", "MASTER", "GRANDMASTER", "CHALLENGER",
];
const DIVISIONS = ["V", "IV", "III", "II", "I"];

export type SortKey = "level" | "rank" | "name";

export type ShownRank =
  | { kind: "current" | "lastSeen"; rank: RankSnapshot }
  | { kind: "season"; rank: SeasonTier; season: SeasonRank };

/**
 * The Solo/Duo rank an account is shown and sorted with: the current one, else
 * the last season from op.gg, else the last rank the vault or hubris.gg saw.
 */
export const shownSoloRank = (profile: Profile | null | undefined): ShownRank | null => {
  const solo = profile?.solo;
  if (solo?.current) return { kind: "current", rank: solo };
  const season = profile?.lastSeason;
  const rank = season?.end ?? season?.peak;
  if (season && rank) return { kind: "season", rank, season };
  return solo ? { kind: "lastSeen", rank: solo } : null;
};

/** Higher is better, -1 without a rank. Tier beats division, division beats LP. */
export const rankScore = (rank: SeasonTier | null | undefined) => {
  const tier = rank ? TIERS.indexOf(rank.tier.toUpperCase()) : -1;
  if (!rank || tier < 0) return -1;
  const division = Math.max(0, DIVISIONS.indexOf(rank.division.toUpperCase()));
  return tier * 1_000_000 + division * 100_000 + (rank.lp ?? 0);
};

export const displayName = (account: Account) =>
  account.profile
    ? `${account.profile.gameName}#${account.profile.tagLine}`
    : account.riotId || account.username;

const level = (account: Account) => account.profile?.level ?? -1;

const byName = (a: Account, b: Account) => displayName(a).localeCompare(displayName(b));
const byLevel = (a: Account, b: Account) => level(b) - level(a);
const score = (account: Account) => rankScore(shownSoloRank(account.profile)?.rank);
const byRank = (a: Account, b: Account) => score(b) - score(a);

const COMPARE: Record<SortKey, (a: Account, b: Account) => number> = {
  level: (a, b) => byLevel(a, b) || byRank(a, b) || byName(a, b),
  rank: (a, b) => byRank(a, b) || byLevel(a, b) || byName(a, b),
  name: byName,
};

/**
 * Level and rank sort descending, so accounts without data end up last.
 * Rank means Solo/Duo; past ranks count like current ones.
 */
export const sortAccounts = (accounts: Account[], key: SortKey) =>
  [...accounts].sort(COMPARE[key]);

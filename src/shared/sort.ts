import type { Account, Profile, RankSnapshot, SeasonRank, SeasonTier } from "./types.ts";

export const TIERS = [
  "IRON", "BRONZE", "SILVER", "GOLD", "PLATINUM",
  "EMERALD", "DIAMOND", "MASTER", "GRANDMASTER", "CHALLENGER",
];
const DIVISIONS = ["V", "IV", "III", "II", "I"];

export type SortKey = "rank" | "level" | "name" | "added";
export type SortDirection = "asc" | "desc";

/** The direction a sort starts with: best rank, highest level, names from A, newest first. */
export const DEFAULT_DIRECTION: Record<SortKey, SortDirection> = {
  rank: "desc",
  level: "desc",
  name: "asc",
  added: "desc",
};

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

type Compare = (a: Account, b: Account) => number;

/** Compares by a value where -1 means "none". Those stay last in both directions. */
const byValue =
  (value: (account: Account) => number, direction: SortDirection): Compare =>
  (a, b) => {
    const first = value(a);
    const second = value(b);
    if (first < 0 || second < 0) return Number(first < 0) - Number(second < 0);
    return direction === "asc" ? first - second : second - first;
  };

const level = (account: Account) => account.profile?.level ?? -1;
const score = (account: Account) => rankScore(shownSoloRank(account.profile)?.rank);
const byName: Compare = (a, b) => displayName(a).localeCompare(displayName(b));
const bannedLast: Compare = (a, b) => Number(a.banned === true) - Number(b.banned === true);

/**
 * Banned accounts always come last, and so do accounts without the sorted value.
 * Rank means Solo/Duo; past ranks count like current ones. `accounts` must be in
 * the order the vault stores them, which is the order they were added in.
 */
export const sortAccounts = (accounts: Account[], key: SortKey, direction: SortDirection) => {
  const byRank = byValue(score, direction);
  const byLevel = byValue(level, direction);
  const position = new Map(accounts.map((account, index) => [account.id, index]));
  const compare: Record<SortKey, Compare> = {
    rank: (a, b) => byRank(a, b) || byLevel(a, b) || byName(a, b),
    level: (a, b) => byLevel(a, b) || byRank(a, b) || byName(a, b),
    name: (a, b) => (direction === "asc" ? byName(a, b) : byName(b, a)),
    added: byValue((account) => position.get(account.id)!, direction),
  };
  return [...accounts].sort((a, b) => bannedLast(a, b) || compare[key](a, b));
};

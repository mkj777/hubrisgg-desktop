import type { Profile, RankSnapshot } from "./types.ts";

/** One row of the `ranked` event, or of `rankedData` from the /db route. */
export type RankedEntry = {
  queueType: string;
  tier: string;
  rank: string;
  leaguePoints: number;
  wins: number;
  losses: number;
  updatedAt?: string;
};

export type RemoteAccount = {
  puuid: string;
  gameName: string;
  tagLine: string;
  /** Sent by the stream: the region the data was really loaded from. */
  region?: string;
  profileIconId: number | null;
  summonerLevel: number | null;
};

export const QUEUES = { solo: "RANKED_SOLO_5x5", flex: "RANKED_FLEX_SR" } as const;

export const toSnapshot = (
  entry: RankedEntry,
  seenAt: string,
  current: boolean,
): RankSnapshot => ({
  tier: entry.tier,
  division: entry.rank,
  lp: entry.leaguePoints,
  wins: entry.wins,
  losses: entry.losses,
  seenAt,
  current,
});

const mergeQueue = (
  entries: RankedEntry[],
  queue: string,
  previous: RankSnapshot | null | undefined,
  now: string,
) => {
  const entry = entries.find((item) => item.queueType === queue);
  if (entry) return toSnapshot(entry, now, true);
  // hubris.gg drops a rank once Riot stops returning it, so the vault keeps it.
  return previous ? { ...previous, current: false } : null;
};

export const mergeProfile = (
  previous: Pick<Profile, "solo" | "flex"> | null,
  account: RemoteAccount,
  ranked: RankedEntry[],
  now: string,
): Profile => ({
  puuid: account.puuid,
  gameName: account.gameName,
  tagLine: account.tagLine,
  level: account.summonerLevel,
  iconId: account.profileIconId,
  fetchedAt: now,
  solo: mergeQueue(ranked, QUEUES.solo, previous?.solo, now),
  flex: mergeQueue(ranked, QUEUES.flex, previous?.flex, now),
});

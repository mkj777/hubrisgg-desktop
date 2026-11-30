import {
  mergeProfile,
  QUEUES,
  toSnapshot,
  type RankedEntry,
  type RemoteAccount,
} from "../shared/profile.ts";
import { parseRiotId } from "../shared/riotId.ts";
import { hasPlayerData, type Account, type Profile } from "../shared/types.ts";
import { readSse } from "./sse.ts";

const API = "https://api.hubris.gg/league";
const TIMEOUT_MS = 60_000;

export class RateLimitError extends Error {
  constructor() {
    super("Rate limit reached on hubris.gg. Try again in a minute.");
  }
}

const MESSAGES: Record<string, string> = {
  "not-found": "No player found for this Riot ID in this region.",
  "bad-request": "hubris.gg could not look up this player.",
  server: "Riot's servers are not answering. Try again later.",
  network: "hubris.gg could not reach Riot. Try again later.",
};

/** The stream answered with an `error` event. `kind` is the backend's RiotError kind. */
class LookupError extends Error {
  readonly kind: string;
  constructor(kind: string) {
    super(MESSAGES[kind] ?? "hubris.gg could not load this profile.");
    this.kind = kind;
  }
}

/** The deployed backend sends messages like "RiotError(not-found, status=404, <url>)". */
const toStreamError = (message = "") => {
  const kind = /^RiotError\(([a-z-]+),/.exec(message)?.[1] ?? "unknown";
  return kind === "rate-limit" ? new RateLimitError() : new LookupError(kind);
};

type Deadline = { signal: AbortSignal; endsAt: number };

export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/**
 * Loads account and ranks through the same stream the website uses to refresh.
 * Both arrive before any match loading, so the connection is closed right after.
 */
const readProfileStream = async (fetch: Fetch, path: string, deadline: Deadline) => {
  // limit=1 keeps the match loading, which the vault does not need, at its minimum.
  const response = await fetch(`${API}${path}?focusQueue=${QUEUES.solo}&limit=1`, {
    headers: { Accept: "text/event-stream" },
    signal: deadline.signal,
  });
  if (response.status === 429) throw new RateLimitError();
  if (!response.ok || !response.body) {
    throw new Error(`hubris.gg answered with status ${response.status}.`);
  }

  let account: RemoteAccount | undefined;
  let ranked: RankedEntry[] | undefined;
  for await (const { event, data } of readSse(response.body)) {
    if (event === "account") account = JSON.parse(data) as RemoteAccount;
    if (event === "ranked") ranked = JSON.parse(data) as RankedEntry[];
    if (account && Array.isArray(ranked)) return { account, ranked };
    if (event === "error") {
      throw toStreamError((JSON.parse(data) as { message?: string }).message);
    }
    // The server waits out Riot's limit. If that takes longer than we would
    // wait, stop now so "Update all" does not queue more work behind it.
    if (event === "cooldown") {
      const { seconds } = JSON.parse(data) as { seconds: number };
      if (seconds * 1000 >= deadline.endsAt - Date.now()) throw new RateLimitError();
    }
  }
  throw new Error("hubris.gg closed the connection before sending the profile.");
};

/**
 * The ranks hubris.gg already has stored. Read before the first refresh, because
 * the refresh deletes ranks that Riot no longer returns. Best effort only.
 */
const readStoredRanks = async (fetch: Fetch, path: string, signal: AbortSignal) => {
  try {
    const response = await fetch(`${API}${path}`, { signal });
    if (!response.ok) return null;
    const { account, rankedData } = (await response.json()) as {
      account: { puuid: string };
      rankedData: RankedEntry[];
    };
    const stored = (queue: string) => {
      const entry = rankedData.find((item) => item.queueType === queue);
      return entry?.updatedAt ? toSnapshot(entry, entry.updatedAt, false) : null;
    };
    // A Riot ID can move to another player, so the caller has to compare puuids.
    return { puuid: account.puuid, solo: stored(QUEUES.solo), flex: stored(QUEUES.flex) };
  } catch {
    return null;
  }
};

/** Only region and Riot ID (or puuid) are sent, never credentials or skins. */
export const fetchProfile = async (
  fetch: Fetch,
  account: Account,
  now = () => new Date().toISOString(),
): Promise<Profile> => {
  if (!hasPlayerData(account.region)) throw new Error("hubris.gg has no PBE data.");
  const riotId = parseRiotId(account.riotId);
  if (!riotId) throw new Error("Add a Riot ID (Name#TAG) to load player data.");

  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const deadline = { signal, endsAt: Date.now() + TIMEOUT_MS };
  const region = encodeURIComponent(account.region);
  const byName = `${region}/${encodeURIComponent(riotId.name)}/${encodeURIComponent(riotId.tag)}`;
  const known = account.profile;

  try {
    const stored = known ? null : await readStoredRanks(fetch, `/db/${byName}`, signal);
    let result;
    if (known) {
      // The puuid follows Riot ID renames. If the server's Riot key changed,
      // stored puuids are rejected as a bad request. Only then is the Riot ID
      // used: after any other error it might already belong to someone else.
      const path = `/profile-stream/puuid/${region}/${encodeURIComponent(known.puuid)}`;
      try {
        result = await readProfileStream(fetch, path, deadline);
      } catch (error) {
        if (!(error instanceof LookupError && error.kind === "bad-request")) throw error;
      }
    }
    if (!result) {
      result = await readProfileStream(fetch, `/stream/${byName}`, deadline);
      // A new puuid cannot be compared with the old one, but a level never drops.
      if (known?.level != null && (result.account.summonerLevel ?? 0) < known.level) {
        throw new Error(
          "This Riot ID seems to belong to another player now. To use it anyway, delete the account and add it again.",
        );
      }
    }

    // After a miss the backend can switch to the region it guesses from the tag.
    const actual = result.account.region;
    if (actual && actual !== account.region) {
      throw new Error(
        `This account is on ${actual.toUpperCase()}, not ${account.region.toUpperCase()}. Change the region and update again.`,
      );
    }

    const previous = known ?? (stored?.puuid === result.account.puuid ? stored : null);
    return mergeProfile(previous, result.account, result.ranked, now());
  } catch (error) {
    if (signal.aborted) throw new Error("hubris.gg did not answer in time.", { cause: error });
    throw error;
  }
};

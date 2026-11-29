import { parseRiotId } from "../shared/riotId.ts";
import { TIERS } from "../shared/sort.ts";
import type { Profile, Region, SeasonRank, SeasonTier } from "../shared/types.ts";
import type { Fetch } from "./hubris.ts";

/**
 * Past season ranks, scraped from the public op.gg profile page: neither the
 * hubris.gg API nor Riot's API has them. This depends on op.gg's page markup
 * and breaks when they change it.
 */
const TIMEOUT_MS = 20_000;

const OPGG_REGIONS: Record<Exclude<Region, "pbe1">, string> = {
  euw1: "euw", eun1: "eune", na1: "na", kr: "kr", br1: "br", la1: "lan", la2: "las",
  oc1: "oce", jp1: "jp", tr1: "tr", ru: "ru", me1: "me", ph2: "ph", sg2: "sg",
  th2: "th", tw2: "tw", vn2: "vn",
};

// Directly follows the rows of the Solo/Duo season table.
const SOLO_TABLE_END = ',"queueType":"TOTAL","gameType":{"game_type":"SOLORANKED"';

type OpggTier = { value?: string; division?: number | string; lp?: string | null };
type OpggRow = {
  season: string;
  rank_entries: { rank_info?: OpggTier; high_rank_info?: OpggTier };
};

const DIVISIONS: Record<string, string> = { "1": "I", "2": "II", "3": "III", "4": "IV", "5": "V" };

const toTier = (info: OpggTier | undefined): SeasonTier | null => {
  const tier = info?.value?.toUpperCase() ?? "";
  if (!TIERS.includes(tier)) return null;
  const lp = Number.parseInt((info?.lp ?? "").replaceAll(",", ""), 10);
  return {
    tier,
    division: DIVISIONS[String(info?.division)] ?? "",
    lp: Number.isNaN(lp) ? null : lp,
  };
};

/** The page ships its data as React Server Component chunks in script tags. */
const pageData = (html: string) =>
  [...html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)]
    .map((match) => JSON.parse(match[1]) as string)
    .join("");

/**
 * The newest past season with a Solo/Duo rank, or null when there is none.
 * Throws when the page does not look as expected.
 */
export const parseLastSeason = (html: string): SeasonRank | null => {
  const data = pageData(html);
  const end = data.indexOf(SOLO_TABLE_END);
  const start = end < 0 ? -1 : data.lastIndexOf('"data":[', end);
  if (start < 0) throw new Error("The op.gg page has an unknown layout.");
  const rows = JSON.parse(data.slice(start + '"data":'.length, end)) as OpggRow[];
  // Newest first. Seasons without a rank are left out or have empty entries.
  for (const row of rows) {
    const seasonEnd = toTier(row.rank_entries.rank_info);
    const peak = toTier(row.rank_entries.high_rank_info);
    if (seasonEnd || peak) return { season: row.season.trim(), end: seasonEnd, peak };
  }
  return null;
};

/**
 * Sends only region and Riot ID. Null when op.gg shows no ranked past season,
 * undefined when it does not know the player (also right after a rename).
 */
export const fetchLastSeason = async (
  fetch: Fetch,
  region: Region,
  riotId: string,
): Promise<SeasonRank | null | undefined> => {
  const id = parseRiotId(riotId);
  if (!id) return null;
  if (region === "pbe1") return undefined;
  const response = await fetch(
    `https://op.gg/lol/summoners/${OPGG_REGIONS[region]}/${encodeURIComponent(id.name)}-${encodeURIComponent(id.tag)}`,
    { headers: { "Accept-Language": "en-US,en" }, signal: AbortSignal.timeout(TIMEOUT_MS) },
  );
  if (response.status === 404) return undefined;
  if (!response.ok) throw new Error(`op.gg answered with status ${response.status}.`);
  return parseLastSeason(await response.text());
};

/**
 * Adds the last season to a freshly loaded profile without a Solo/Duo rank. A
 * failing op.gg lookup never fails the update; the earlier result is kept.
 */
export const addLastSeason = async (
  fetch: Fetch,
  region: Region,
  previous: Profile | null,
  profile: Profile,
): Promise<Profile> => {
  if (profile.solo?.current) return { ...profile, lastSeason: null, lastSeasonFailed: false };
  try {
    const riotId = `${profile.gameName}#${profile.tagLine}`;
    const found = await fetchLastSeason(fetch, region, riotId);
    const lastSeason = found === undefined ? (previous?.lastSeason ?? null) : found;
    return { ...profile, lastSeason, lastSeasonFailed: false };
  } catch {
    return { ...profile, lastSeason: previous?.lastSeason ?? null, lastSeasonFailed: true };
  }
};

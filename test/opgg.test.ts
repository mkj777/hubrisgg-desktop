import { describe, expect, it } from "vitest";
import type { Fetch } from "../src/main/hubris.ts";
import { addLastSeason, fetchLastSeason, parseLastSeason } from "../src/main/opgg.ts";
import { rankScore, shownSoloRank, sortAccounts } from "../src/shared/sort.ts";
import type { Account, Profile, RankSnapshot, SeasonRank } from "../src/shared/types.ts";

const info = (value: string, division: number | string, lp: string | null) => ({
  value, division, lp,
});
const none = info("Unranked", "$undefined", null);
const row = (season: string, end: object, peak: object = none) => ({
  season, rank_entries: { rank_info: end, high_rank_info: peak },
});

const table = (type: string, rows: object[]) =>
  `["$","$L1",null,{"data":${JSON.stringify(rows)},"queueType":"TOTAL","gameType":{"game_type":"${type}"}}]`;

/** Shaped like the real page: payload split across several script chunks. */
const page = (...tables: string[]) => {
  const payload = `0:["$",{"data":[1]}]\n1:${tables.join("\n2:")}`;
  const half = Math.floor(payload.length / 2);
  return [payload.slice(0, half), payload.slice(half)]
    .map((part) => `<script>self.__next_f.push([1,${JSON.stringify(part)}])</script>`)
    .join("");
};

const solo = (rows: object[]) =>
  page(table("SOLORANKED", rows), table("FLEXRANKED", []));

describe("parseLastSeason", () => {
  it("returns end and peak of the newest season", () => {
    const html = solo([
      row("S2025 ", info("MASTER", 1, "285"), info("CHALLENGER", 1, "1,255")),
      row("S2024 S3", info("IRON", 4, "1")),
    ]);
    expect(parseLastSeason(html)).toEqual({
      season: "S2025",
      end: { tier: "MASTER", division: "I", lp: 285 },
      peak: { tier: "CHALLENGER", division: "I", lp: 1255 },
    });
  });

  it("skips seasons without any rank and keeps a missing peak empty", () => {
    const html = solo([row("S2025 ", none), row("S2024 S3", info("DIAMOND", 4, "0"))]);
    expect(parseLastSeason(html)).toEqual({
      season: "S2024 S3", end: { tier: "DIAMOND", division: "IV", lp: 0 }, peak: null,
    });
  });

  it("keeps division 5 of old seasons and sorts it below IV", () => {
    const found = parseLastSeason(solo([row("S8", info("DIAMOND", 5, "10"))]));
    expect(found?.end?.division).toBe("V");
    expect(rankScore(found?.end)).toBeLessThan(
      rankScore({ tier: "DIAMOND", division: "IV", lp: 0 }),
    );
    expect(rankScore(found?.end)).toBeGreaterThan(
      rankScore({ tier: "PLATINUM", division: "I", lp: 99 }),
    );
  });

  it("returns null for an empty Solo/Duo table, even with Flex history", () => {
    const html = page(
      table("SOLORANKED", []),
      table("FLEXRANKED", [row("S2025 ", info("GOLD", 1, "5"))]),
    );
    expect(parseLastSeason(html)).toBeNull();
  });

  it("does not take Flex rows when they come first", () => {
    const html = page(
      table("FLEXRANKED", [row("S2025 ", info("GOLD", 1, "5"))]),
      table("SOLORANKED", [row("S2025 ", info("SILVER", 2, "5"))]),
    );
    expect(parseLastSeason(html)?.end?.tier).toBe("SILVER");
  });

  it("throws on a changed layout instead of reporting unranked", () => {
    expect(() => parseLastSeason("<html></html>")).toThrow("unknown layout");
  });
});

const answer = (response: () => Response) => {
  const urls: string[] = [];
  const fetch: Fetch = async (url) => {
    urls.push(url);
    return response();
  };
  return { fetch, urls };
};

const snapshot = (tier: string, current: boolean): RankSnapshot => ({
  tier, division: "II", lp: 10, wins: 1, losses: 1, seenAt: "2026-01-01T00:00:00Z", current,
});
const season: SeasonRank = {
  season: "S2025", end: { tier: "DIAMOND", division: "IV", lp: 20 }, peak: null,
};
const profile = (over: Partial<Profile> = {}): Profile => ({
  puuid: "p", gameName: "Hide on bush", tagLine: "KR1", level: 100, iconId: 1,
  fetchedAt: "2026-01-01T00:00:00Z", solo: null, flex: null, ...over,
});

describe("fetchLastSeason", () => {
  it("builds the op.gg URL from region and Riot ID only", async () => {
    const { fetch, urls } = answer(() => new Response(solo([])));
    await fetchLastSeason(fetch, "eun1", "Hide on bush#KR1");
    expect(urls).toEqual(["https://op.gg/lol/summoners/eune/Hide%20on%20bush-KR1"]);
  });

  it("tells an unknown player apart from a player without past seasons", async () => {
    const unknown = answer(() => new Response("", { status: 404 }));
    expect(await fetchLastSeason(unknown.fetch, "kr", "A b#C1")).toBeUndefined();
    const empty = answer(() => new Response(solo([])));
    expect(await fetchLastSeason(empty.fetch, "kr", "A b#C1")).toBeNull();
  });
});

describe("addLastSeason", () => {
  it("does not ask op.gg for a currently ranked account", async () => {
    const { fetch, urls } = answer(() => new Response(solo([])));
    const result = await addLastSeason(fetch, "kr", null, profile({ solo: snapshot("GOLD", true) }));
    expect(urls).toHaveLength(0);
    expect(result.lastSeason).toBeNull();
  });

  it("keeps a stored season when op.gg does not know the player", async () => {
    const { fetch } = answer(() => new Response("", { status: 404 }));
    const result = await addLastSeason(fetch, "kr", profile({ lastSeason: season }), profile());
    expect(result).toMatchObject({ lastSeason: season, lastSeasonFailed: false });
  });

  it("drops a stored season when op.gg shows an empty history", async () => {
    const { fetch } = answer(() => new Response(solo([])));
    const result = await addLastSeason(fetch, "kr", profile({ lastSeason: season }), profile());
    expect(result.lastSeason).toBeNull();
  });

  it.each([
    ["blocked", () => new Response("", { status: 403 })],
    ["changed", () => new Response("<html></html>")],
  ])("keeps the earlier result and flags it when op.gg is %s", async (_name, respond) => {
    const { fetch } = answer(respond);
    const result = await addLastSeason(fetch, "kr", profile({ lastSeason: season }), profile());
    expect(result).toMatchObject({ lastSeason: season, lastSeasonFailed: true });
  });
});

describe("shown Solo/Duo rank", () => {
  it("prefers a current rank, then op.gg, then last seen", () => {
    const current = profile({ solo: snapshot("GOLD", true), lastSeason: season });
    const both = profile({ solo: snapshot("GOLD", false), lastSeason: season });
    const seen = profile({ solo: snapshot("GOLD", false) });
    expect(shownSoloRank(current)?.kind).toBe("current");
    expect(shownSoloRank(both)).toMatchObject({ kind: "season", rank: { tier: "DIAMOND" } });
    expect(shownSoloRank(seen)?.kind).toBe("lastSeen");
    expect(shownSoloRank(profile())).toBeNull();
  });

  it("uses the peak only when a season has no end rank", () => {
    const peakOnly = { season: "S2025", end: null, peak: { tier: "GOLD", division: "I", lp: null } };
    const shown = shownSoloRank(profile({ lastSeason: peakOnly }));
    expect(shown?.rank.tier).toBe("GOLD");
    expect(rankScore(shown?.rank)).toBeGreaterThan(0);
  });

  it("sorts an op.gg rank like a normal rank", () => {
    const account = (id: string, value: Profile): Account => ({
      id, username: id, password: "x", region: "kr", riotId: "", email: "", notes: "",
      skinIds: [], profile: { ...value, gameName: id },
    });
    const sorted = sortAccounts(
      [
        account("platinum-now", profile({ solo: snapshot("PLATINUM", true) })),
        account("diamond-last-season", profile({ lastSeason: season })),
      ],
      "rank",
      "desc",
    );
    expect(sorted.map((item) => item.id)).toEqual(["diamond-last-season", "platinum-now"]);
  });
});

import { describe, expect, it } from "vitest";
import { mergeProfile, type RankedEntry, type RemoteAccount } from "../src/shared/profile.ts";
import { parseRiotId } from "../src/shared/riotId.ts";
import { sortAccounts } from "../src/shared/sort.ts";
import { inUpdateAll, type Account, type RankSnapshot } from "../src/shared/types.ts";

const rank = (tier: string, division: string, lp: number, current = true): RankSnapshot => ({
  tier, division, lp, wins: 10, losses: 5, seenAt: "2026-01-01T00:00:00Z", current,
});

const account = (name: string, level: number | null, solo: RankSnapshot | null = null): Account => ({
  id: name, username: name, password: "x", region: "euw1", riotId: "", email: "", notes: "",
  skinIds: [],
  profile: level === null ? null : {
    puuid: name, gameName: name, tagLine: "EUW", level, iconId: 1,
    fetchedAt: "2026-01-01T00:00:00Z", solo, flex: null,
  },
});

const names = (accounts: Account[]) => accounts.map((item) => item.id);

describe("sortAccounts", () => {
  const ids = (list: Account[], key: "rank" | "level" | "name", direction: "asc" | "desc") =>
    names(sortAccounts(list, key, direction));

  it("turns around, but keeps accounts without a value last", () => {
    const list = [
      account("none", null),
      account("gold", 30, rank("GOLD", "I", 0)),
      account("iron", 400, rank("IRON", "IV", 0)),
      account("unranked", 100),
    ];
    expect(ids(list, "rank", "asc")).toEqual(["iron", "gold", "unranked", "none"]);
    expect(ids(list, "rank", "desc")).toEqual(["gold", "iron", "unranked", "none"]);
    expect(ids(list, "level", "asc")).toEqual(["gold", "unranked", "iron", "none"]);
    expect(ids(list, "name", "desc")).toEqual(["unranked", "none", "iron", "gold"]);
  });

  it.each([
    ["rank", "desc"], ["rank", "asc"], ["level", "desc"],
    ["level", "asc"], ["name", "asc"], ["name", "desc"],
  ] as const)("keeps banned accounts last for %s %s", (key, direction) => {
    const banned = { ...account("m-banned", 999, rank("CHALLENGER", "I", 999)), banned: true };
    const list = [banned, account("none", null), account("z", 1, rank("IRON", "IV", 0))];
    expect(ids(list, key, direction).at(-1)).toBe("m-banned");
  });

  it("sorts by when an account was added, from the order of the input", () => {
    const list = [
      account("old", 500),
      { ...account("banned", 1), banned: true },
      account("middle", null),
      account("new", 30),
    ];
    expect(names(sortAccounts(list, "added", "desc"))).toEqual(["new", "middle", "old", "banned"]);
    expect(names(sortAccounts(list, "added", "asc"))).toEqual(["old", "middle", "new", "banned"]);
  });

  it("sorts by level, highest first, accounts without data last", () => {
    const list = [account("none", null), account("low", 30), account("high", 400)];
    expect(names(sortAccounts(list, "level", "desc"))).toEqual(["high", "low", "none"]);
  });

  it("orders tier before division before LP, and Master+ by LP within a tier", () => {
    const list = [
      account("goldIV", 1, rank("GOLD", "IV", 99)),
      account("goldI", 1, rank("GOLD", "I", 0)),
      account("goldIlp", 1, rank("GOLD", "I", 50)),
      account("plat", 1, rank("PLATINUM", "IV", 0)),
      account("master", 1, rank("MASTER", "I", 2089)),
      account("gm", 1, rank("GRANDMASTER", "I", 500)),
      account("unranked", 999),
    ];
    expect(names(sortAccounts(list, "rank", "desc"))).toEqual([
      "gm", "master", "plat", "goldIlp", "goldI", "goldIV", "unranked",
    ]);
  });

  it("counts a last seen rank with its value", () => {
    const list = [
      account("silver", 1, rank("SILVER", "I", 0)),
      account("oldGold", 1, rank("GOLD", "IV", 0, false)),
    ];
    expect(names(sortAccounts(list, "rank", "desc"))).toEqual(["oldGold", "silver"]);
  });

  it("does not change the input", () => {
    const list = [account("a", 1), account("b", 2)];
    sortAccounts(list, "level", "desc");
    expect(names(list)).toEqual(["a", "b"]);
  });
});

describe("mergeProfile", () => {
  const remote: RemoteAccount = {
    puuid: "p", gameName: "Name", tagLine: "EUW", profileIconId: 7, summonerLevel: 100,
  };
  const soloEntry: RankedEntry = {
    queueType: "RANKED_SOLO_5x5", tier: "GOLD", rank: "II", leaguePoints: 40, wins: 20, losses: 10,
  };

  it("stores a returned rank as current", () => {
    const profile = mergeProfile(null, remote, [soloEntry], "now");
    expect(profile.solo).toMatchObject({ tier: "GOLD", current: true, seenAt: "now" });
    expect(profile.flex).toBeNull();
    expect(profile.level).toBe(100);
  });

  it("keeps the last seen rank with its old date when the queue disappears", () => {
    const first = mergeProfile(null, remote, [soloEntry], "first");
    const second = mergeProfile(first, remote, [], "second");
    const third = mergeProfile(second, remote, [], "third");
    expect(third.solo).toMatchObject({ tier: "GOLD", current: false, seenAt: "first" });
    expect(third.fetchedAt).toBe("third");
  });

  it("replaces a last seen rank once a new one arrives", () => {
    const old = { solo: rank("IRON", "IV", 0, false), flex: null };
    expect(mergeProfile(old, remote, [soloEntry], "now").solo?.tier).toBe("GOLD");
  });
});

describe("parseRiotId", () => {
  it("splits at the last #", () => {
    expect(parseRiotId("  Hide on bush#KR1 ")).toEqual({ name: "Hide on bush", tag: "KR1" });
  });

  it.each(["", "name", "#tag", "name#", "a#b#c"])("rejects %j", (value) => {
    expect(parseRiotId(value)).toBeNull();
  });
});

describe("inUpdateAll", () => {
  const withId = (item: Account): Account => ({ ...item, riotId: `${item.id}#EUW` });

  it("loads a banned account until it has player data, then leaves it to its own button", () => {
    expect(inUpdateAll({ ...withId(account("new", null)), banned: true })).toBe(true);
    expect(inUpdateAll({ ...withId(account("loaded", 30)), banned: true })).toBe(false);
    expect(inUpdateAll(withId(account("active", 30)))).toBe(true);
  });

  it("skips accounts without Riot ID and PBE accounts", () => {
    expect(inUpdateAll(account("noId", null))).toBe(false);
    expect(inUpdateAll({ ...withId(account("pbe", null)), region: "pbe1" })).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { fetchProfile, type Fetch } from "../src/main/hubris.ts";
import { fetchLastSeason } from "../src/main/opgg.ts";
import { groupAccounts, REGION_NAMES } from "../src/shared/groups.ts";
import { REGIONS, type Account, type Region } from "../src/shared/types.ts";

const account = (id: string, region: Region, banned = false): Account => ({
  id, username: id, password: "x", region, riotId: "", email: "", notes: "",
  skinIds: [], banned, profile: null,
});

const shape = (accounts: Account[]) =>
  groupAccounts(accounts).map((group) => [group.label, group.accounts.map((item) => item.id)]);

describe("groupAccounts", () => {
  it("orders groups like the region dropdown and keeps the order inside them", () => {
    const sorted = [
      account("pbe", "pbe1"),
      account("kr-best", "kr"),
      account("na", "na1"),
      account("euw-b", "euw1"),
      account("kr-second", "kr"),
      account("euw-a", "euw1"),
    ];
    expect(shape(sorted)).toEqual([
      ["Europe West", ["euw-b", "euw-a"]],
      ["North America", ["na"]],
      ["Korea", ["kr-best", "kr-second"]],
      ["PBE", ["pbe"]],
    ]);
  });

  it("moves banned accounts of all regions into one group at the bottom", () => {
    const sorted = [
      account("kr-banned", "kr", true),
      account("vn", "vn2"),
      account("euw-banned", "euw1", true),
    ];
    expect(shape(sorted)).toEqual([
      ["Vietnam", ["vn"]],
      ["Banned", ["kr-banned", "euw-banned"]],
    ]);
  });

  it("has no empty groups", () => {
    expect(groupAccounts([])).toEqual([]);
  });

  it("names every region", () => {
    expect(REGIONS.every((region) => REGION_NAMES[region])).toBe(true);
  });
});

describe("PBE", () => {
  it("sends nothing to hubris.gg or op.gg, which have no PBE data", async () => {
    const urls: string[] = [];
    const fetch: Fetch = async (url) => {
      urls.push(url);
      return new Response("");
    };
    const pbe = { ...account("a", "pbe1"), riotId: "Name#PBE" };
    await expect(fetchProfile(fetch, pbe)).rejects.toThrow("no PBE data");
    expect(await fetchLastSeason(fetch, "pbe1", "Name#PBE")).toBeUndefined();
    expect(urls).toEqual([]);
  });
});

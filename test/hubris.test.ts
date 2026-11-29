import { describe, expect, it } from "vitest";
import { fetchProfile, RateLimitError, type Fetch } from "../src/main/hubris.ts";
import { readSse } from "../src/main/sse.ts";
import type { Account } from "../src/shared/types.ts";

/** A response body that arrives in tiny chunks, so events are split mid-line. */
const stream = (text: string, chunkSize = 7) => {
  const bytes = new TextEncoder().encode(text);
  let offset = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (offset >= bytes.length) return controller.close();
      controller.enqueue(bytes.slice(offset, (offset += chunkSize)));
    },
  });
};

const event = (name: string, data: unknown) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
const sse = (...events: string[]) => new Response(stream(`retry: 2000\n\n${events.join("")}`));

const remote = {
  puuid: "puuid-1", gameName: "Hïde on bush", tagLine: "KR1", region: "kr",
  profileIconId: 6, summonerLevel: 946,
};
const entry = {
  queueType: "RANKED_SOLO_5x5", tier: "MASTER", rank: "I", leaguePoints: 6, wins: 4, losses: 3,
};
const ok = () => sse(event("account", remote), event("ranked", [entry]), event("done", {}));
// Message format of the deployed backend (riot/http/errors.ts).
const riotError = (kind: string, status: number) => () =>
  sse(event("error", { message: `RiotError(${kind}, status=${status}, https://euw1.api.riotgames.com/x)` }));
const notFound = riotError("not-found", 404);
const badPuuid = riotError("bad-request", 400);
const notStored = () => new Response("{}", { status: 404 });

const account: Account = {
  id: "1", username: "login-name", password: "login-password", region: "kr",
  riotId: "Hïde on bush#KR1", email: "mail@example.com", notes: "my notes",
  skinIds: ["103001"], profile: null,
};

const fakeFetch = (route: (url: string) => Response) => {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetch: Fetch = async (url, init) => {
    calls.push({ url, init });
    return route(url);
  };
  return { fetch, calls };
};

describe("readSse", () => {
  it("handles split chunks, multibyte characters, heartbeats and retry", async () => {
    const events = [];
    const body = stream(`retry: 2000\n\n: heartbeat 1\n\n${event("account", remote)}`, 3);
    for await (const item of readSse(body)) events.push(item);
    expect(events).toEqual([{ event: "account", data: JSON.stringify(remote) }]);
  });
});

describe("fetchProfile", () => {
  it("loads level, icon and rank by Riot ID", async () => {
    const { fetch } = fakeFetch((url) => (url.includes("/db/") ? notStored() : ok()));
    const profile = await fetchProfile(fetch, account, () => "now");
    expect(profile).toMatchObject({ level: 946, iconId: 6, puuid: "puuid-1" });
    expect(profile.solo).toMatchObject({ tier: "MASTER", lp: 6, current: true });
  });

  it("sends only region and Riot ID, never credentials or skins", async () => {
    const { fetch, calls } = fakeFetch((url) => (url.includes("/db/") ? notStored() : ok()));
    await fetchProfile(fetch, account);
    const sent = decodeURIComponent(calls.map((call) => call.url + JSON.stringify(call.init)).join());
    for (const secret of ["login-name", "login-password", "mail@example.com", "my notes", "103001"]) {
      expect(sent).not.toContain(secret);
    }
    expect(calls.every((call) => call.url.startsWith("https://api.hubris.gg/league/"))).toBe(true);
    expect(calls.every((call) => !call.init.method && !call.init.body)).toBe(true);
  });

  const storedFor = (puuid: string) => ({
    account: { puuid },
    rankedData: [{ ...entry, tier: "DIAMOND", updatedAt: "2025-05-01T00:00:00Z" }],
  });

  it("ignores a stored rank of the player who had the Riot ID before", async () => {
    const { fetch } = fakeFetch((url) =>
      url.includes("/db/")
        ? Response.json(storedFor("someone-else"))
        : sse(event("account", remote), event("ranked", [])),
    );
    expect((await fetchProfile(fetch, account)).solo).toBeNull();
  });

  it("takes the stored rank as last seen when Riot returns none", async () => {
    const stored = storedFor("puuid-1");
    const { fetch, calls } = fakeFetch((url) =>
      url.includes("/db/") ? Response.json(stored) : sse(event("account", remote), event("ranked", [])),
    );
    const profile = await fetchProfile(fetch, account);
    expect(profile.solo).toMatchObject({
      tier: "DIAMOND", current: false, seenAt: "2025-05-01T00:00:00Z",
    });
    // The stored rank has to be read before the refresh deletes it.
    expect(calls[0].url).toContain("/db/");
  });

  const loaded: Account = {
    ...account,
    profile: {
      puuid: "puuid-1", gameName: "Old", tagLine: "KR1", level: 1, iconId: 1,
      fetchedAt: "x", solo: null, flex: null,
    },
  };

  it("refreshes by puuid once known, without reading /db again", async () => {
    const { fetch, calls } = fakeFetch(ok);
    await fetchProfile(fetch, loaded);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toContain("/profile-stream/puuid/kr/puuid-1?");
  });

  it("falls back to the Riot ID when the puuid is rejected", async () => {
    const { fetch, calls } = fakeFetch((url) => (url.includes("/puuid/") ? badPuuid() : ok()));
    await fetchProfile(fetch, loaded);
    expect(calls.map((call) => new URL(call.url).pathname.split("/")[2])).toEqual([
      "profile-stream", "stream",
    ]);
  });

  it("turns a backend error into a readable message without the internal URL", async () => {
    const { fetch } = fakeFetch((url) => (url.includes("/db/") ? notStored() : notFound()));
    await expect(fetchProfile(fetch, account)).rejects.toThrow(
      /^No player found for this Riot ID in this region\.$/,
    );
  });

  it.each([
    ["server", 503],
    ["network", 0],
    ["not-found", 404],
  ])("does not look up the old Riot ID after a %s error", async (kind, status) => {
    const { fetch, calls } = fakeFetch((url) =>
      url.includes("/puuid/") ? riotError(kind, status)() : ok(),
    );
    await expect(fetchProfile(fetch, loaded)).rejects.toThrow();
    expect(calls).toHaveLength(1);
  });

  it("rejects a fallback result that looks like another player", async () => {
    const { fetch } = fakeFetch((url) => (url.includes("/puuid/") ? badPuuid() : ok()));
    const veteran = { ...loaded, profile: { ...loaded.profile!, level: 2000 } };
    await expect(fetchProfile(fetch, veteran)).rejects.toThrow("another player");
  });

  it.each([
    ["a Riot 429 inside the stream", riotError("rate-limit", 429)],
    ["a cooldown longer than the timeout", () => sse(event("cooldown", { seconds: 110 }))],
  ])("reports %s as a rate limit", async (_name, respond) => {
    const { fetch, calls } = fakeFetch(respond);
    await expect(fetchProfile(fetch, loaded)).rejects.toBeInstanceOf(RateLimitError);
    expect(calls).toHaveLength(1);
  });

  it("waits through a short cooldown", async () => {
    const { fetch } = fakeFetch(() =>
      sse(event("cooldown", { seconds: 2 }), event("account", remote), event("ranked", [entry])),
    );
    expect((await fetchProfile(fetch, loaded)).level).toBe(946);
  });

  it("stores nothing when the data comes from another region", async () => {
    const { fetch } = fakeFetch(ok);
    await expect(fetchProfile(fetch, { ...loaded, region: "na1" })).rejects.toThrow("on KR, not NA1");
  });

  it("stops at a rate limit instead of trying the fallback", async () => {
    const { fetch, calls } = fakeFetch(() => new Response("{}", { status: 429 }));
    await expect(fetchProfile(fetch, loaded)).rejects.toBeInstanceOf(RateLimitError);
    expect(calls).toHaveLength(1);
  });

  it("fails when the stream ends early, so no half profile is stored", async () => {
    const { fetch } = fakeFetch((url) =>
      url.includes("/db/") ? notStored() : sse(event("account", remote)),
    );
    await expect(fetchProfile(fetch, account)).rejects.toThrow("closed the connection");
  });

  it("needs a Riot ID and sends nothing without one", async () => {
    const { fetch, calls } = fakeFetch(ok);
    await expect(fetchProfile(fetch, { ...account, riotId: "" })).rejects.toThrow("Riot ID");
    expect(calls).toHaveLength(0);
  });
});

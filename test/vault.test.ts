import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createVault, type Codec } from "../src/main/vault.ts";
import type { AccountInput, Profile } from "../src/shared/types.ts";

// Stands in for safeStorage: not secure, but unreadable without the codec.
const codec: Codec = {
  encrypt: async (text) => Buffer.from(`enc:${Buffer.from(text).toString("base64")}`),
  decrypt: async (data) => {
    const raw = data.toString();
    if (!raw.startsWith("enc:")) throw new Error("not encrypted");
    return Buffer.from(raw.slice(4), "base64").toString();
  },
};

const input: AccountInput = {
  username: "user", password: " secret ", region: "euw1", riotId: "Name#EUW",
  email: "", notes: "", skinIds: ["1001", "1001"],
};

const profile: Profile = {
  puuid: "p", gameName: "Renamed", tagLine: "EUW", level: 50, iconId: 1,
  fetchedAt: "2026-01-01T00:00:00Z", solo: null, flex: null,
};

let dir: string;
let path: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "vault-test-"));
  path = join(dir, "vault.bin");
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe("vault", () => {
  it("starts empty and persists encrypted across instances", async () => {
    const vault = createVault(path, codec);
    expect(await vault.list()).toEqual([]);
    const created = await vault.create(input);
    expect(created.skinIds).toEqual(["1001"]);
    expect(created.password).toBe(" secret ");
    expect((await readFile(path)).toString()).not.toContain("secret");
    expect(await createVault(path, codec).list()).toEqual([created]);
  });

  it("never overwrites a file it cannot read", async () => {
    await writeFile(path, "garbage");
    const vault = createVault(path, codec);
    await expect(vault.list()).rejects.toThrow("left untouched");
    await expect(vault.create(input)).rejects.toThrow("left untouched");
    expect((await readFile(path)).toString()).toBe("garbage");
  });

  it("does not start empty when only the backup is left", async () => {
    const vault = createVault(path, codec);
    await vault.create(input);
    await vault.create({ ...input, username: "second" });
    await rm(path);
    await expect(createVault(path, codec).list()).rejects.toThrow(".bak");
    await expect(createVault(path, codec).create(input)).rejects.toThrow("missing");
  });

  // Sorting by "Added" relies on this.
  it("keeps accounts in the order they were added, through edits and updates", async () => {
    const vault = createVault(path, codec);
    const first = await vault.create({ ...input, username: "first" });
    const second = await vault.create({ ...input, username: "second" });
    await vault.create({ ...input, username: "third" });
    await vault.update(first.id, { ...first, notes: "edited" });
    await vault.setProfile(second, profile);
    const stored = await createVault(path, codec).list();
    expect(stored.map((account) => account.username)).toEqual(["first", "second", "third"]);
  });

  it("keeps player data when only the spelling of the Riot ID changes", async () => {
    const vault = createVault(path, codec);
    const created = await vault.create(input);
    const loaded = await vault.setProfile(created, { ...profile, gameName: "name" });
    const edited = await vault.update(loaded.id, { ...loaded, riotId: "NAME#euw" });
    expect(edited.profile).not.toBeNull();
  });

  it("stores the ban and keeps player data when it changes", async () => {
    const vault = createVault(path, codec);
    const created = await vault.create(input);
    expect(created.banned).toBe(false);
    const loaded = await vault.setProfile(created, profile);
    const banned = await vault.update(loaded.id, { ...loaded, banned: true });
    expect(banned.profile).toEqual(profile);
    expect((await createVault(path, codec).list())[0].banned).toBe(true);
  });

  it("keeps the previous version as .bak", async () => {
    const vault = createVault(path, codec);
    await vault.create(input);
    await vault.create({ ...input, username: "second" });
    const backup = JSON.parse(await codec.decrypt(await readFile(`${path}.bak`)));
    expect(backup.accounts).toHaveLength(1);
  });

  it("does not lose accounts when writes run at the same time", async () => {
    const vault = createVault(path, codec);
    await Promise.all(["a", "b", "c"].map((username) => vault.create({ ...input, username })));
    expect(await createVault(path, codec).list()).toHaveLength(3);
  });

  it("keeps the old state when encryption fails", async () => {
    let fail = false;
    const vault = createVault(path, {
      ...codec,
      encrypt: (text) => (fail ? Promise.reject(new Error("no key")) : codec.encrypt(text)),
    });
    const created = await vault.create(input);
    fail = true;
    await expect(vault.remove(created.id)).rejects.toThrow("no key");
    expect(await vault.list()).toEqual([created]);
  });

  it.each([
    [{ username: " " }, "Username"],
    [{ password: "" }, "Password"],
    [{ region: "moon1" as AccountInput["region"] }, "Region"],
    [{ riotId: "NoTag" }, "Riot ID"],
  ])("rejects %j", async (change, message) => {
    await expect(createVault(path, codec).create({ ...input, ...change })).rejects.toThrow(message);
  });

  it("accepts an account without a Riot ID, email, notes or skins", async () => {
    const created = await createVault(path, codec).create({ ...input, riotId: "", skinIds: [] });
    expect(created.riotId).toBe("");
  });

  it("drops player data only when Riot ID or region change", async () => {
    const vault = createVault(path, codec);
    const created = await vault.create(input);
    const loaded = await vault.setProfile(created, profile);
    expect(loaded.riotId).toBe("Renamed#EUW");

    const same = await vault.update(loaded.id, { ...loaded, notes: "hi" });
    expect(same.profile).toEqual(profile);
    const moved = await vault.update(loaded.id, { ...same, region: "na1" });
    expect(moved.profile).toBeNull();
  });

  it("ignores a refresh result for a Riot ID that was changed meanwhile", async () => {
    const vault = createVault(path, codec);
    const created = await vault.create(input);
    await vault.update(created.id, { ...input, riotId: "Other#EUW" });
    await expect(vault.setProfile(created, profile)).rejects.toThrow("changed during");
    expect((await vault.list())[0].profile).toBeNull();
  });

  it("does not revive a removed account", async () => {
    const vault = createVault(path, codec);
    const created = await vault.create(input);
    await vault.remove(created.id);
    await expect(vault.setProfile(created, profile)).rejects.toThrow("not found");
    expect(await vault.list()).toEqual([]);
  });
});

import { randomUUID } from "node:crypto";
import { access, copyFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { parseRiotId } from "../shared/riotId.ts";
import { REGIONS, type Account, type AccountInput, type Profile } from "../shared/types.ts";

/** Encrypts the whole vault file. In the app this is Electron's safeStorage. */
export type Codec = {
  encrypt(text: string): Promise<Buffer>;
  decrypt(data: Buffer): Promise<string>;
};

type VaultFile = { version: 1; accounts: Account[] };

const text = (value: unknown) => (typeof value === "string" ? value : "");

/** Checks input from the renderer and drops unknown fields. */
export const cleanInput = (input: AccountInput): AccountInput => {
  const username = text(input.username).trim();
  const password = text(input.password);
  const riotId = text(input.riotId).trim();
  if (!username) throw new Error("Username is required.");
  if (!password) throw new Error("Password is required.");
  if (!REGIONS.includes(input.region)) throw new Error("Region is required.");
  if (riotId && !parseRiotId(riotId)) throw new Error("Riot ID must look like Name#TAG.");
  const skinIds = Array.isArray(input.skinIds) ? input.skinIds.map(text).filter(Boolean) : [];
  return {
    username,
    password,
    region: input.region,
    riotId,
    email: text(input.email).trim(),
    notes: text(input.notes),
    skinIds: [...new Set(skinIds)],
    banned: input.banned === true,
  };
};

/** Riot IDs ignore case, so a change in spelling alone is the same player. */
const lookupKey = ({ riotId, region }: AccountInput) => {
  const parsed = parseRiotId(riotId);
  return `${region} ${parsed ? `${parsed.name}#${parsed.tag}`.toLowerCase() : ""}`;
};
const sameLookup = (a: AccountInput, b: AccountInput) => lookupKey(a) === lookupKey(b);

const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false,
  );

export const createVault = (path: string, codec: Codec) => {
  let cache: Account[] | null = null;
  let queue: Promise<unknown> = Promise.resolve();

  const load = async (): Promise<Account[]> => {
    if (cache) return cache;
    let data: Buffer;
    try {
      data = await readFile(path);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      // Starting empty next to a leftover copy would overwrite it on later saves.
      for (const copy of [`${path}.bak`, `${path}.tmp`]) {
        if (await exists(copy)) {
          throw new Error(
            `The vault file is missing, but a copy exists. To restore it, rename ${copy} to ${path}`,
          );
        }
      }
      return (cache = []);
    }
    // A file that cannot be read must never be replaced by an empty vault, so
    // this throws and every write fails with it.
    try {
      const file = JSON.parse(await codec.decrypt(data)) as VaultFile;
      if (file.version !== 1 || !Array.isArray(file.accounts)) throw new Error("Unknown format");
      return (cache = file.accounts);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(
        `The vault file could not be opened and was left untouched: ${path} (previous version: ${path}.bak). Reason: ${reason}`,
        { cause: error },
      );
    }
  };

  const save = async (accounts: Account[]) => {
    const file: VaultFile = { version: 1, accounts };
    const data = await codec.encrypt(JSON.stringify(file));
    await mkdir(dirname(path), { recursive: true });
    await writeFile(`${path}.tmp`, data, { flush: true });
    await copyFile(path, `${path}.bak`).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
    });
    await rename(`${path}.tmp`, path);
    cache = accounts;
  };

  /** Runs one operation at a time, so two writes cannot overwrite each other. */
  const exclusive = <T>(task: () => Promise<T>) => {
    const result = queue.then(task);
    queue = result.catch(() => {});
    return result;
  };

  const find = (accounts: Account[], id: string) => {
    const account = accounts.find((item) => item.id === id);
    if (!account) throw new Error("Account not found.");
    return account;
  };

  const replace = async (accounts: Account[], next: Account) => {
    await save(accounts.map((item) => (item.id === next.id ? next : item)));
    return next;
  };

  return {
    list: () => exclusive(load),
    get: (id: string) => exclusive(async () => find(await load(), id)),
    create: (input: AccountInput) =>
      exclusive(async () => {
        const accounts = await load();
        const account: Account = { ...cleanInput(input), id: randomUUID(), profile: null };
        await save([...accounts, account]);
        return account;
      }),
    update: (id: string, input: AccountInput) =>
      exclusive(async () => {
        const accounts = await load();
        const previous = find(accounts, id);
        const next = cleanInput(input);
        // Player data belongs to a Riot ID and region; a change drops it.
        const profile = sameLookup(previous, next) ? previous.profile : null;
        return replace(accounts, { ...next, id, profile });
      }),
    remove: (id: string) =>
      exclusive(async () => {
        const accounts = await load();
        find(accounts, id);
        await save(accounts.filter((item) => item.id !== id));
        return null;
      }),
    /** Stores a refresh result. `requested` is the account as it was when the refresh began. */
    setProfile: (requested: Account, profile: Profile) =>
      exclusive(async () => {
        const accounts = await load();
        const account = find(accounts, requested.id);
        if (!sameLookup(account, requested)) {
          throw new Error("Riot ID or region changed during the refresh. Refresh again.");
        }
        // Follow a rename, so the stored Riot ID stays the one hubris.gg knows.
        const riotId = `${profile.gameName}#${profile.tagLine}`;
        return replace(accounts, { ...account, riotId, profile });
      }),
  };
};

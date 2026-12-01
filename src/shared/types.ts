export const REGIONS = [
  "euw1", "eun1", "na1", "kr", "br1", "la1", "la2", "oc1", "jp1",
  "tr1", "ru", "me1", "ph2", "sg2", "th2", "tw2", "vn2", "pbe1",
] as const;
export type Region = (typeof REGIONS)[number];

/** hubris.gg and op.gg do not know the PBE, so nothing is looked up for it. */
export const hasPlayerData = (region: Region) => region !== "pbe1";

/** Fields the user sets. Riot ID, email, notes, skins and the ban are optional. */
export type AccountInput = {
  username: string;
  password: string;
  region: Region;
  riotId: string;
  email: string;
  notes: string;
  skinIds: string[];
  /** Missing in older vault files, which counts as not banned. */
  banned?: boolean;
};

export type RankSnapshot = {
  tier: string;
  division: string;
  lp: number;
  wins: number;
  losses: number;
  /** When hubris.gg last had this rank. */
  seenAt: string;
  /** False once a refresh no longer returns the queue: "last seen". */
  current: boolean;
};

export type SeasonTier = {
  tier: string;
  division: string;
  lp: number | null;
};

/** A past Solo/Duo season from op.gg. At least one of `end` and `peak` is set. */
export type SeasonRank = {
  season: string;
  end: SeasonTier | null;
  peak: SeasonTier | null;
};

export type Profile = {
  puuid: string;
  gameName: string;
  tagLine: string;
  level: number | null;
  iconId: number | null;
  fetchedAt: string;
  solo: RankSnapshot | null;
  flex: RankSnapshot | null;
  /** Only looked up without a current Solo/Duo rank. Missing in older vault files. */
  lastSeason?: SeasonRank | null;
  /** True when the last op.gg lookup failed. */
  lastSeasonFailed?: boolean;
};

export type Account = AccountInput & {
  id: string;
  profile: Profile | null;
};

/**
 * Whether "Update all" loads this account. A banned account is loaded once, until it has
 * player data; after that only its own Update button refreshes it.
 */
export const inUpdateAll = (account: Account) =>
  Boolean(account.riotId) &&
  hasPlayerData(account.region) &&
  !(account.banned && account.profile);

export type Result<T> =
  | { ok: true; value: T }
  | { ok: false; error: string; rateLimited?: boolean };

export type VaultApi = {
  list(): Promise<Result<Account[]>>;
  create(input: AccountInput): Promise<Result<Account>>;
  update(id: string, input: AccountInput): Promise<Result<Account>>;
  remove(id: string): Promise<Result<null>>;
  refresh(id: string): Promise<Result<Account>>;
  /** A secret is removed from the clipboard again after 30 seconds. */
  copy(text: string, secret: boolean): Promise<void>;
};

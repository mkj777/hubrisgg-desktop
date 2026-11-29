export const REGIONS = [
  "euw1", "eun1", "na1", "kr", "br1", "la1", "la2", "oc1", "jp1",
  "tr1", "ru", "me1", "ph2", "sg2", "th2", "tw2", "vn2",
] as const;
export type Region = (typeof REGIONS)[number];

/** Fields the user types in. Riot ID, email, notes and skins are optional. */
export type AccountInput = {
  username: string;
  password: string;
  region: Region;
  riotId: string;
  email: string;
  notes: string;
  skinIds: string[];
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

export type Profile = {
  puuid: string;
  gameName: string;
  tagLine: string;
  level: number | null;
  iconId: number | null;
  fetchedAt: string;
  solo: RankSnapshot | null;
  flex: RankSnapshot | null;
};

export type Account = AccountInput & {
  id: string;
  profile: Profile | null;
};

export type Result<T> =
  | { ok: true; value: T }
  | { ok: false; error: string; rateLimited?: boolean };

export type VaultApi = {
  list(): Promise<Result<Account[]>>;
  create(input: AccountInput): Promise<Result<Account>>;
  update(id: string, input: AccountInput): Promise<Result<Account>>;
  remove(id: string): Promise<Result<null>>;
  refresh(id: string): Promise<Result<Account>>;
  copy(text: string): Promise<void>;
};

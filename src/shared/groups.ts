import { REGIONS, type Account, type Region } from "./types.ts";

/** Written out as on hubris.gg. */
export const REGION_NAMES: Record<Region, string> = {
  euw1: "Europe West",
  eun1: "Europe Nordic & East",
  na1: "North America",
  kr: "Korea",
  br1: "Brazil",
  la1: "Latin America North",
  la2: "Latin America South",
  oc1: "Oceania",
  jp1: "Japan",
  tr1: "Turkey",
  ru: "Russia",
  me1: "Middle East",
  ph2: "Philippines",
  sg2: "Singapore",
  th2: "Thailand",
  tw2: "Taiwan",
  vn2: "Vietnam",
  pbe1: "PBE",
};

export type AccountGroup = {
  key: Region | "banned";
  label: string;
  accounts: Account[];
};

/**
 * One group per region, in the order of the region dropdown, and all banned
 * accounts in one group below them. Keeps the order of the given accounts.
 */
export const groupAccounts = (sorted: Account[]): AccountGroup[] => {
  const groups: AccountGroup[] = REGIONS.map((region) => ({
    key: region,
    label: REGION_NAMES[region],
    accounts: sorted.filter((account) => account.region === region && !account.banned),
  }));
  groups.push({
    key: "banned",
    label: "Banned",
    accounts: sorted.filter((account) => account.banned),
  });
  return groups.filter((group) => group.accounts.length > 0);
};

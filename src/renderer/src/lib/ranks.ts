export type TierColors = {
  from: string;
  to: string;
};

export type RankLike = {
  tier: string;
  rank?: string | null;
} | null;

export const TIER_COLORS: Record<string, TierColors> = {
  IRON: { from: "#49443f", to: "#9b9288" },
  BRONZE: { from: "#7a4a2e", to: "#c98350" },
  SILVER: { from: "#6b7177", to: "#c7cdd2" },
  GOLD: { from: "#8a6a1f", to: "#e6c75d" },
  PLATINUM: { from: "#2d6359", to: "#62d3c8" },
  EMERALD: { from: "#1f5a35", to: "#4ed17d" },
  DIAMOND: { from: "#2c5a8a", to: "#7bb4e0" },
  MASTER: { from: "#6b2c8a", to: "#c781ff" },
  GRANDMASTER: { from: "#8a2c2c", to: "#ee7770" },
  CHALLENGER: { from: "#8a6a1f", to: "#f3dd72" },
  UNRANKED: { from: "#4a4a4a", to: "#777777" },
};

const TIER_LABELS: Record<string, string> = {
  IRON: "Iron",
  BRONZE: "Bronze",
  SILVER: "Silver",
  GOLD: "Gold",
  PLATINUM: "Platinum",
  EMERALD: "Emerald",
  DIAMOND: "Diamond",
  MASTER: "Master",
  GRANDMASTER: "Grandmaster",
  CHALLENGER: "Challenger",
};

export const getTierColors = (tier: string | null | undefined) =>
  TIER_COLORS[(tier ?? "").toUpperCase()] ?? TIER_COLORS.UNRANKED;

export const getRankTone = (rank: RankLike | undefined) =>
  rank?.tier ? getTierColors(rank.tier).to : TIER_COLORS.UNRANKED.to;

/** Muted single tones for rank text and bars on match and live game rows. */
export const TIER_BAR_COLORS: Record<string, string> = {
  IRON: "#5a5550",
  BRONZE: "#8a5a3c",
  SILVER: "#8a8a8a",
  GOLD: "#9a8240",
  PLATINUM: "#458577",
  EMERALD: "#2f7a4d",
  DIAMOND: "#5984a8",
  MASTER: "#8a5fae",
  GRANDMASTER: "#a05050",
  CHALLENGER: "#a89548",
};

const DIV_ROMAN_TO_NUM: Record<string, string> = {
  I: "1",
  II: "2",
  III: "3",
  IV: "4",
};

/** "Emerald 2", "M 120LP": short enough for a participant row. */
export const formatCompactRankLabel = (tier: string, rank: string, lp: number) => {
  const t = tier.toUpperCase();
  if (t === "MASTER") return `M ${lp}LP`;
  if (t === "GRANDMASTER") return `GM ${lp}LP`;
  if (t === "CHALLENGER") return `CH ${lp}LP`;
  const titled = t.charAt(0) + t.slice(1).toLowerCase();
  const divNum = DIV_ROMAN_TO_NUM[(rank ?? "").toUpperCase()] ?? "";
  return `${titled} ${divNum}`;
};

export const formatRankLabel = (rank: RankLike | undefined) => {
  if (!rank?.tier) return "Unranked";

  const normalizedTier = rank.tier.toUpperCase();
  const tierLabel = TIER_LABELS[normalizedTier] ?? rank.tier;
  const division = rank.rank?.trim();

  return division ? `${tierLabel} ${division}` : tierLabel;
};

const TIER_ORDER = [
  "IRON",
  "BRONZE",
  "SILVER",
  "GOLD",
  "PLATINUM",
  "EMERALD",
  "DIAMOND",
  "MASTER",
  "GRANDMASTER",
  "CHALLENGER",
];
const DIVISION_ORDER = ["IV", "III", "II", "I"];
const DIVISION_TO_NUMBER: Record<string, string> = {
  I: "1",
  II: "2",
  III: "3",
  IV: "4",
};

export const getNextRankShort = (
  tier: string,
  division: string,
): string | null => {
  const t = tier.toUpperCase();
  const tIdx = TIER_ORDER.indexOf(t);
  if (tIdx === -1) return null;
  if (t === "MASTER") return "GM";
  if (t === "GRANDMASTER") return "CH";
  if (t === "CHALLENGER") return null;
  const dIdx = DIVISION_ORDER.indexOf((division ?? "").toUpperCase());
  if (dIdx === -1) return null;
  if (dIdx < DIVISION_ORDER.length - 1) {
    return `${t.slice(0, 1)}${DIVISION_TO_NUMBER[DIVISION_ORDER[dIdx + 1]]}`;
  }
  const nextTier = TIER_ORDER[tIdx + 1];
  if (!nextTier) return null;
  if (nextTier === "MASTER") return "M";
  return `${nextTier.slice(0, 1)}4`;
};

export const isApexTier = (tier: string) => {
  const t = tier.toUpperCase();
  return t === "MASTER" || t === "GRANDMASTER" || t === "CHALLENGER";
};

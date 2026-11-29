/** Splits "Name#TAG" at the last "#". Returns null when either part is missing. */
export const parseRiotId = (value: string) => {
  const normalized = value.normalize("NFC").trim();
  const hash = normalized.lastIndexOf("#");
  if (hash < 1) return null;
  const name = normalized.slice(0, hash).trim();
  const tag = normalized.slice(hash + 1).trim();
  if (!name || !tag || name.includes("#")) return null;
  return { name, tag };
};

/**
 * Says which player an account points to. Riot IDs ignore case, so a change in
 * spelling alone is the same player.
 */
export const lookupKey = ({ riotId, region }: { riotId: string; region: string }) => {
  const parsed = parseRiotId(riotId);
  return `${region} ${parsed ? `${parsed.name}#${parsed.tag}`.toLowerCase() : ""}`;
};

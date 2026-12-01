export const SITE_ORIGIN = "https://hubris.gg";
export const SITE_URL = `${SITE_ORIGIN}/`;

/**
 * What to do with a URL that a page wants to open:
 * "site" belongs in the website view, "external" opens in the system browser,
 * "drop" is ignored (anything that is not https).
 */
export type UrlDecision = "site" | "external" | "drop";

export const decideUrl = (raw: string): UrlDecision => {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return "drop";
  }
  if (url.protocol !== "https:") return "drop";
  // A login in the URL never belongs to a link we follow.
  if (url.username || url.password) return "drop";
  return url.origin === SITE_ORIGIN ? "site" : "external";
};

export const isSiteUrl = (raw: string) => decideUrl(raw) === "site";

export type KeyInput = {
  type: string;
  key: string;
  alt: boolean;
  control: boolean;
  shift: boolean;
  meta: boolean;
};

/** Browser shortcuts for the website. */
export const shortcutFor = (input: KeyInput): "back" | "forward" | "reload" | null => {
  if (input.type !== "keyDown" || input.meta) return null;
  if (input.alt) {
    if (input.control || input.shift) return null;
    if (input.key === "ArrowLeft") return "back";
    if (input.key === "ArrowRight") return "forward";
    return null;
  }
  if (input.key === "F5" && !input.shift) return "reload";
  if ((input.key === "r" || input.key === "R") && input.control && !input.shift) return "reload";
  return null;
};

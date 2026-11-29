import { useEffect, useState } from "react";

const API = "https://api.hubris.gg";
const DDRAGON = "https://ddragon.leagueoflegends.com";

export type Skin = {
  id: string;
  name: string;
  champion: string;
  /** Portrait loading screen art, as shown in champion select and loading. */
  image: string;
};

type ChampionFull = {
  data: Record<
    string,
    { name: string; skins: { id: string; num: number; name: string; parentSkin?: number }[] }
  >;
};

const getJson = async <T>(url: string): Promise<T> => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return (await response.json()) as T;
};

/** Runs a loader once and shares the result; a failure is retried on the next call. */
const once = <T>(load: () => Promise<T>) => {
  let pending: Promise<T> | null = null;
  return () =>
    (pending ??= load().catch((error: unknown) => {
      pending = null;
      throw error;
    }));
};

const loadVersion = once(async () =>
  (await getJson<{ version: string }>(`${API}/static-data/version`)).version,
);

// Riot spells the files of these skins differently from the champion key.
const FIDDLESTICKS_CAPITAL_S = new Set([9, 27, 37, 46]);
const artName = (key: string, num: number) =>
  key === "Fiddlesticks" && FIDDLESTICKS_CAPITAL_S.has(num) ? "FiddleSticks" : key;

// The hubris.gg API has no single list of all skins, so the catalogue comes from
// Data Dragon. The art itself is served through the hubris.gg asset proxy.
const loadSkins = once(async () => {
  const version = await loadVersion();
  const { data } = await getJson<ChampionFull>(
    `${DDRAGON}/cdn/${version}/data/en_US/championFull.json`,
  );
  return Object.entries(data).flatMap(([key, champion]) =>
    champion.skins
      // Chromas and variants have a parent and no splash art of their own.
      .filter((skin) => skin.parentSkin === undefined)
      .map((skin): Skin => ({
        id: skin.id,
        name: skin.name === "default" ? champion.name : skin.name,
        champion: champion.name,
        image: `${API}/assets/ddragon-img/champion/loading/${artName(key, skin.num)}_${skin.num}.jpg`,
      })),
  );
});

const useLoaded = <T>(load: () => Promise<T>) => {
  const [state, setState] = useState<{ data: T | null; failed: boolean }>({
    data: null,
    failed: false,
  });
  useEffect(() => {
    let active = true;
    const run = () =>
      load().then(
        (data) => active && setState({ data, failed: false }),
        () => active && setState({ data: null, failed: true }),
      );
    void run();
    // Try again once the connection is back.
    window.addEventListener("online", run);
    return () => {
      active = false;
      window.removeEventListener("online", run);
    };
  }, [load]);
  return state;
};

export const useSkins = () => useLoaded(loadSkins);

export const useProfileIconUrl = (iconId: number | null | undefined) => {
  const { data: version } = useLoaded(loadVersion);
  return version && iconId != null
    ? `${API}/assets/profileicon/${version}/${iconId}?w=96`
    : null;
};

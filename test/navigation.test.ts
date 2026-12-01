import { describe, expect, it } from "vitest";
import { decideUrl, shortcutFor, type KeyInput } from "../src/main/navigation.ts";

describe("decideUrl", () => {
  it("keeps hubris.gg in the site view", () => {
    expect(decideUrl("https://hubris.gg/")).toBe("site");
    expect(decideUrl("https://hubris.gg/about?x=1#top")).toBe("site");
    expect(decideUrl("https://hubris.gg/profile/euw1/a/b")).toBe("site");
  });
  it("opens other https URLs in the system browser", () => {
    expect(decideUrl("https://www.op.gg/summoners/euw/a-b")).toBe("external");
    expect(decideUrl("https://api.hubris.gg/x")).toBe("external");
    expect(decideUrl("https://www.hubris.gg/")).toBe("external");
    expect(decideUrl("https://hubris.gg.evil.example/")).toBe("external");
    expect(decideUrl("https://hubris.gg:8443/")).toBe("external");
  });
  it("drops everything that is not https", () => {
    for (const url of [
      "http://hubris.gg/",
      "file:///C:/Windows/System32/calc.exe",
      "javascript:alert(1)",
      "data:text/html,hi",
      "ms-settings:",
      "steam://run/1",
      "chrome-error://chromewebdata/",
      "about:blank",
      "/relative",
      "",
      "not a url",
    ]) {
      expect(decideUrl(url)).toBe("drop");
    }
  });
  it("drops URLs with a login, even when they look like hubris.gg", () => {
    expect(decideUrl("https://user:pw@hubris.gg/")).toBe("drop");
    expect(decideUrl("https://hubris.gg@evil.example/")).toBe("drop");
  });
});

describe("shortcutFor", () => {
  const key = (key: string, mods: Partial<KeyInput> = {}): KeyInput => ({
    type: "keyDown",
    key,
    alt: false,
    control: false,
    shift: false,
    meta: false,
    ...mods,
  });
  it("maps the browser shortcuts", () => {
    expect(shortcutFor(key("ArrowLeft", { alt: true }))).toBe("back");
    expect(shortcutFor(key("ArrowRight", { alt: true }))).toBe("forward");
    expect(shortcutFor(key("F5"))).toBe("reload");
    expect(shortcutFor(key("r", { control: true }))).toBe("reload");
    expect(shortcutFor(key("R", { control: true }))).toBe("reload");
  });
  it("folds the sidebar and opens its pages", () => {
    expect(shortcutFor(key("s", { control: true }))).toBe("toggle-sidebar");
    expect(shortcutFor(key("S", { control: true }))).toBe("toggle-sidebar");
    expect(shortcutFor(key("1", { control: true }))).toBe("search");
    expect(shortcutFor(key("2", { control: true }))).toBe("multisearch");
    expect(shortcutFor(key("3", { control: true }))).toBe("top-players");
  });
  it("ignores everything else", () => {
    expect(shortcutFor(key("ArrowLeft"))).toBeNull();
    expect(shortcutFor(key("ArrowLeft", { alt: true, control: true }))).toBeNull();
    expect(shortcutFor(key("r"))).toBeNull();
    expect(shortcutFor(key("r", { control: true, shift: true }))).toBeNull();
    expect(shortcutFor(key("F5", { alt: true }))).toBeNull();
    expect(shortcutFor(key("F5", { type: "keyUp" }))).toBeNull();
    expect(shortcutFor(key("ArrowLeft", { alt: true, meta: true }))).toBeNull();
    expect(shortcutFor(key("s"))).toBeNull();
    expect(shortcutFor(key("s", { control: true, shift: true }))).toBeNull();
    expect(shortcutFor(key("s", { control: true, alt: true }))).toBeNull();
    expect(shortcutFor(key("1"))).toBeNull();
    for (const k of ["0", "4", "9", "1.5", "+1"]) expect(shortcutFor(key(k, { control: true }))).toBeNull();
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSecretClipboard } from "../src/main/secretClipboard.ts";

const setup = () => {
  const state = { text: "" };
  const clipboard = createSecretClipboard({
    readText: async () => state.text,
    writeText: async (text) => {
      state.text = text;
    },
    clear: () => (state.text = ""),
  });
  return { state, clipboard };
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("secret clipboard", () => {
  it("clears a password after 30 seconds, not before", async () => {
    const { state, clipboard } = setup();
    await clipboard.copy("pw", true);
    await vi.advanceTimersByTimeAsync(29_999);
    expect(state.text).toBe("pw");
    await vi.advanceTimersByTimeAsync(1);
    expect(state.text).toBe("");
  });

  it("leaves a username alone", async () => {
    const { state, clipboard } = setup();
    await clipboard.copy("user", false);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(state.text).toBe("user");
  });

  it("does not remove something copied elsewhere meanwhile", async () => {
    const { state, clipboard } = setup();
    await clipboard.copy("pw", true);
    state.text = "from another app";
    await vi.advanceTimersByTimeAsync(30_000);
    expect(state.text).toBe("from another app");
  });

  it("restarts the 30 seconds when a password is copied again", async () => {
    const { state, clipboard } = setup();
    await clipboard.copy("first", true);
    await vi.advanceTimersByTimeAsync(20_000);
    await clipboard.copy("second", true);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(state.text).toBe("second");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(state.text).toBe("");
  });

  it("clears a pending password on quit", async () => {
    const { state, clipboard } = setup();
    await clipboard.copy("pw", true);
    await clipboard.clearNow();
    expect(state.text).toBe("");
  });
});

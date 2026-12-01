import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { chooseUserData } from "../src/main/userData.ts";

describe("chooseUserData", () => {
  it("keeps the folder of the old product name", () => {
    expect(chooseUserData("C:\Users\a\AppData\Roaming", false)).toBe(
      join("C:\Users\a\AppData\Roaming", "hubris.gg Vault"),
    );
  });

  it("leaves an explicit --user-data-dir alone", () => {
    expect(chooseUserData("C:\Users\a\AppData\Roaming", true)).toBeNull();
  });
});

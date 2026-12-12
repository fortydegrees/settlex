import { describe, expect, it } from "vitest";
import { getSystemAccountMenuItems } from "../systemAccountMenuModel";

describe("getSystemAccountMenuItems", () => {
  it("reserves the account menu for signed-in players", () => {
    expect(
      getSystemAccountMenuItems("guest").map((item) => item.action)
    ).toEqual([]);
  });

  it("returns only production claimed-account actions", () => {
    expect(
      getSystemAccountMenuItems("claimed").map((item) => item.action)
    ).toEqual(["games", "account", "signOut"]);
  });
});

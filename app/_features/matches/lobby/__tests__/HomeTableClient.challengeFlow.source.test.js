import fs from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (filePath) =>
  fs.readFileSync(resolve(process.cwd(), filePath), "utf8");

describe("home table challenge and busy feedback", () => {
  it("routes Play a Friend to the private lobby it creates", () => {
    const source = read("app/_features/matches/lobby/useLobbyHomeActions.js");

    expect(source).toContain("activeActionId");
    expect(source).toContain('setActiveActionId("friend")');
    expect(source).toContain("router.push(created.lobbyUrl)");
    expect(source).not.toContain("setChallengeState({");
  });

});

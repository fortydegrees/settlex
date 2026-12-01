import { InitializeGame } from "boardgame.io/dist/cjs/internal.js";
import { describe, expect, it } from "vitest";
import { ServerCatan, SocketCatan } from "../serverGame.js";

const seedOf = (game) =>
  InitializeGame({ game, numPlayers: 2, setupData: { modeId: "duel" } }).plugins.random.data.seed;

describe("match RNG seed", () => {
  it.each([["socket-facing", SocketCatan], ["server-internal", ServerCatan]])(
    "gives every %s match its own unguessable seed",
    (_label, game) => {
      const seeds = [seedOf(game), seedOf(game), seedOf(game)];

      expect(new Set(seeds).size).toBe(3);
      // boardgame.io's default is the creation time in base 36 (at most 10 characters).
      for (const seed of seeds) expect(seed).toMatch(/^[0-9a-f]{32}$/);
    }
  );
});

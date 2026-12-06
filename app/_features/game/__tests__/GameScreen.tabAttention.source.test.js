import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path) => readFileSync(resolve(process.cwd(), path), "utf8");

const between = (source, start, end) => {
  const startIndex = source.indexOf(start);
  const endIndex = source.indexOf(end, startIndex + start.length);
  return source.slice(startIndex, endIndex);
};

describe("GameScreen tab attention wiring", () => {
  it("releases turn attention on turn changes, game-over, and unmount while the controller restores visible metadata", () => {
    const source = read("app/_features/game/GameScreen.js");
    const effect = between(
      source,
      "useEffect(() => {\n    if (shouldRequestYourTurnAttention)",
      "latestPlayerViewMapRef.current"
    );

    expect(effect).toContain('tabAttention.request("your-turn")');
    expect(effect).toContain('tabAttention.release("your-turn")');
    expect(effect).toContain("return () => {");
    expect(effect).toContain("shouldRequestYourTurnAttention");
    expect(source).not.toContain("document.title");
    expect(source).not.toContain('addEventListener("visibilitychange"');
    expect(source).not.toContain('new Audio("/sounds/turn-start.mp3")');
  });
});

describe("match-found attention wiring", () => {
  // Match-found attention and board-ready arming before navigation are exercised
  // through the real lobby hook/controller in PublicMatchmaking.stories.jsx.

  it("primes the board-ready cue while matchmaking is searching", () => {
    const source = read("app/_features/home/HomeTableClient.js");

    expect(source).toContain('audio.preload = "auto"');
    expect(source).toContain(
      'lobby.searchState?.phase === "searching") gameStartSound.prime()'
    );
  });
});

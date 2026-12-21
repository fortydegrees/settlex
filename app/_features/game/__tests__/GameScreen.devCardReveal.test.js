import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { presentDevCardPurchase } from "../effects/cardTransferPayloads";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const gameScreenPath = path.resolve(process.cwd(), "app/_features/game/GameScreen.js");
const gamePath = path.resolve(process.cwd(), "lib/game-runtime/Game.js");

describe("GameScreen dev card reveal wiring", () => {
  it.each(["0", "1", null])("waits for the right purchase animation for viewer %s", viewer => {
    const reveal = vi.fn(), transfer = vi.fn(), onComplete = vi.fn();
    const payload = { playerId: "0", cardType: "victoryPoint" };
    presentDevCardPurchase({ payload, onComplete }, viewer, reveal, transfer);
    if (viewer === "0") {
      expect(reveal).toHaveBeenCalledWith(payload, onComplete);
      expect(transfer).not.toHaveBeenCalled();
    } else {
      expect(reveal).not.toHaveBeenCalled();
      const [flight, landed] = transfer.mock.calls[0];
      expect(flight.transfers[0]).toMatchObject({ kind: "dev", fromKind: "bank", toPlayerId: "0" });
      expect(flight).not.toHaveProperty("cardType");
      expect(flight.transfers[0]).not.toHaveProperty("cardType");
      expect(landed).toBe(onComplete);
    }
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("freezes the local hand and vp badge until the reveal completes", () => {
    const source = fs.readFileSync(gameScreenPath, "utf8");

    expect(source).toContain("getVisibleDevCardsDuringReveal");
    expect(source).toContain("const frozenVpSnapshot =");
    expect(source).toContain(
      "activeDevCardReveal?.vpSnapshot ?? pendingDevCardReveal?.vpSnapshot"
    );
    expect(source).toContain("vpDisplayOverride={frozenVpSnapshot}");
  });

  it("does not delay board state updates for the purchase reveal effect", () => {
    const source = fs.readFileSync(gamePath, "utf8");

    expect(source).toMatch(
      /buyDevCardReveal:\s*{\s*create:\s*\(value\)\s*=>\s*value,\s*duration:\s*0\s*}/s
    );
  });
});

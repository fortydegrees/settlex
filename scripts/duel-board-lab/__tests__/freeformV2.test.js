import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { canonicalBoardHash, hashBoard } from "../analysis/symmetry.mjs";
import { materializeBoardSource } from "../../../lib/game-runtime/setup/boardSources.js";
import { BOARD_SOURCE_IDS } from "../../../lib/shared/gameModes.js";
import { DUEL_FAIR_BOARD_CATALOG as previous } from "../../../lib/game-runtime/setup/catalogs/duelFairFreeformV1.generated.js";
import { DUEL_FAIR_BOARD_CATALOG as current } from "../../../lib/game-runtime/setup/catalogs/duelFairFreeformV2.generated.js";

const path = new URL("../../../lib/game-runtime/setup/catalogs/duel-fair-freeform-v2.json", import.meta.url);
const published = JSON.parse(readFileSync(path, "utf8"));
const draw = (value) => materializeBoardSource({
  boardSourceId: BOARD_SOURCE_IDS.DUEL_FAIR_FREEFORM_V2,
  rng: () => value
});

describe("Fair Freeform V2", () => {
  it("draws the verified layouts, including ports, without reusing a V1 seed", () => {
    expect(current.id).toBe("duel-fair-freeform-v2");
    expect(published.id).toBe(current.id);
    expect(current.evaluatorIdentity).toEqual(published.evaluator.identity);
    expect(current.evaluatorVersion).toEqual(published.evaluator.version);
    expect(current.seeds.length).toBeGreaterThan(0);
    expect(current.seeds).toEqual(published.entries.map(e => e.seed));
    expect(current.seeds).toHaveLength(published.selection.size);
    const old = new Set(previous.seeds);
    const seen = new Set();
    for (const [i, entry] of published.entries.entries()) {
      expect(old.has(entry.seed)).toBe(false);
      const board = draw((i + 0.5) / current.seeds.length);
      expect(board.boardSourceId).toBe(current.id);
      expect(board.boardConfigId).toBe("standard-random");
      expect(board.boardProvenance).toMatchObject({
        sourceKind: "catalog", catalogId: current.id, catalogRank: i + 1,
        seed: entry.seed, projectionId: "settlegraph-v2-native-ports-v1",
        evaluatorIdentity: published.evaluator.identity
      });
      expect(entry.rank).toBe(i + 1);
      expect(hashBoard(board.tiles)).toBe(entry.boardHash);
      const symmetry = canonicalBoardHash(board.tiles);
      expect(symmetry).toBe(entry.canonicalSymmetryHash);
      expect(seen.has(symmetry)).toBe(false);
      seen.add(symmetry);
    }
  });

  it("keeps the old catalogue addressable and the new draw within bounds", () => {
    const old = materializeBoardSource({ boardSourceId: previous.id, rng: () => 0 });
    expect(old.boardProvenance).toMatchObject({ catalogId: previous.id, seed: 5669, catalogRank: 1 });
    expect(draw(0).boardProvenance.seed).toBe(current.seeds[0]);
    expect(draw(1 - Number.EPSILON).boardProvenance.seed).toBe(current.seeds.at(-1));
    expect(() => draw(1)).toThrow();
    expect(() => draw(-1)).toThrow();
  });
});

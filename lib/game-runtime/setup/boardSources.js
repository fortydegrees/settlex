import {
  generateBoard,
  makeDeterministicRng,
  resolveBoardConfig
} from "@settlehex/game-core";
import { BOARD_SOURCE_IDS } from "../../shared/gameModes.js";
import { DUEL_FAIR_BOARD_CATALOG } from "./catalogs/duelFairOfficialV1.generated.js";
import { DUEL_FAIR_BOARD_CATALOG as FREEFORM_V1 } from "./catalogs/duelFairFreeformV1.generated.js";
import { DUEL_FAIR_BOARD_CATALOG as FREEFORM_V2 } from "./catalogs/duelFairFreeformV2.generated.js";
import { projectSettleGraphV2Ports, SETTLEGRAPH_V2_PORT_PROJECTION_ID } from "./settleGraphPorts.mjs";

const createGeneratedSource = ({ id, boardConfigId, generatorFamily, generatorVersion }) =>
  Object.freeze({
    id,
    kind: "generated",
    boardConfigId,
    boardConfig: resolveBoardConfig(boardConfigId),
    generatorFamily,
    generatorVersion
  });

const createFreeformSource = (catalog) => Object.freeze({
  id: catalog.id,
  kind: "catalog-projection",
  boardConfigId: catalog.boardConfigId,
  boardConfig: resolveBoardConfig(catalog.boardConfigId),
  catalog,
  projectionId: SETTLEGRAPH_V2_PORT_PROJECTION_ID
});

export const BOARD_SOURCES = Object.freeze({
  [BOARD_SOURCE_IDS.DUEL_FAIR_OFFICIAL_V1]: Object.freeze({
    id: BOARD_SOURCE_IDS.DUEL_FAIR_OFFICIAL_V1,
    kind: "catalog",
    boardConfigId: DUEL_FAIR_BOARD_CATALOG.boardConfigId,
    boardConfig: resolveBoardConfig(DUEL_FAIR_BOARD_CATALOG.boardConfigId),
    catalog: DUEL_FAIR_BOARD_CATALOG
  }),
  [BOARD_SOURCE_IDS.SETTLEGRAPH_V2_NATIVE_V1]: Object.freeze({
    id: BOARD_SOURCE_IDS.SETTLEGRAPH_V2_NATIVE_V1,
    kind: "catalog-projection",
    boardConfigId: DUEL_FAIR_BOARD_CATALOG.boardConfigId,
    boardConfig: resolveBoardConfig(DUEL_FAIR_BOARD_CATALOG.boardConfigId),
    catalog: DUEL_FAIR_BOARD_CATALOG,
    projectionId: SETTLEGRAPH_V2_PORT_PROJECTION_ID
  }),
  [BOARD_SOURCE_IDS.DUEL_FAIR_FREEFORM_V1]: createFreeformSource(FREEFORM_V1),
  [BOARD_SOURCE_IDS.DUEL_FAIR_FREEFORM_V2]: createFreeformSource(FREEFORM_V2),
  [BOARD_SOURCE_IDS.GENERATED_OFFICIAL_SPIRAL_V1]: createGeneratedSource({
    id: BOARD_SOURCE_IDS.GENERATED_OFFICIAL_SPIRAL_V1,
    boardConfigId: "standard-official-spiral",
    generatorFamily: "official-spiral",
    generatorVersion: "official-spiral-v1"
  }),
  [BOARD_SOURCE_IDS.GENERATED_RANDOM_V1]: createGeneratedSource({
    id: BOARD_SOURCE_IDS.GENERATED_RANDOM_V1,
    boardConfigId: "standard-random",
    generatorFamily: "freeform-random",
    generatorVersion: "freeform-random-v1"
  })
});

export const resolveBoardSource = (id) => {
  if (!Object.hasOwn(BOARD_SOURCES, id)) throw new Error(`Unknown board source: ${id}`);
  return BOARD_SOURCES[id];
};

const assertRng = (rng) => {
  if (typeof rng !== "function") throw new Error("rng must be a function");
};

const selectCatalogIndex = (randomValue, size) => {
  if (!Number.isFinite(randomValue) || randomValue < 0 || randomValue >= 1) {
    throw new Error(
      "catalog random value must be finite from 0 up to, but not including, 1"
    );
  }
  return Math.floor(randomValue * size);
};

export const selectCatalogEntry = ({ randomValue, seeds }) => {
  if (!Array.isArray(seeds) || seeds.length === 0) {
    throw new Error("catalog seeds must not be empty");
  }
  const index = selectCatalogIndex(randomValue, seeds.length);
  const seed = seeds[index];
  if (!Number.isInteger(seed)) {
    throw new Error("catalog seed must be an integer");
  }
  return { index, seed };
};

export const materializeBoardSource = ({ boardSourceId, rng }) => {
  assertRng(rng);
  const source = resolveBoardSource(boardSourceId);

  if (source.kind === "catalog" || source.kind === "catalog-projection") {
    const { index, seed } = selectCatalogEntry({
      randomValue: rng(),
      seeds: source.catalog.seeds
    });
    const provenance = {
      sourceKind: "catalog",
      catalogId: source.catalog.id,
      catalogRank: index + 1,
      seed,
      generatorFamily: source.catalog.generatorFamily,
      generatorVersion: source.catalog.generatorVersion,
      evaluatorVersion: source.catalog.evaluatorVersion,
      evaluatorIdentity: source.catalog.evaluatorIdentity
    };
    const generatedTiles = generateBoard(source.boardConfig, makeDeterministicRng(seed));
    return {
      boardSourceId: source.id,
      boardConfigId: source.boardConfigId,
      boardProvenance: Object.freeze(
        source.projectionId
          ? { ...provenance, projectionId: source.projectionId }
          : provenance
      ),
      tiles: source.projectionId
        ? projectSettleGraphV2Ports(generatedTiles)
        : generatedTiles
    };
  }

  return {
    boardSourceId: source.id,
    boardConfigId: source.boardConfigId,
    boardProvenance: Object.freeze({
      sourceKind: "generated",
      generatorFamily: source.generatorFamily,
      generatorVersion: source.generatorVersion
    }),
    tiles: generateBoard(source.boardConfig, rng)
  };
};

export const materializeCustomBoard = ({ boardConfig, rng }) => {
  assertRng(rng);
  if (boardConfig == null || typeof boardConfig !== "object") {
    throw new Error("boardConfig must be an object");
  }
  return {
    boardSourceId: "custom",
    boardConfigId: "custom",
    boardProvenance: Object.freeze({ sourceKind: "custom" }),
    tiles: generateBoard(boardConfig, rng)
  };
};

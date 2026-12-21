export const BOARD_SOURCE_IDS = Object.freeze({
  DUEL_FAIR_OFFICIAL_V1: "duel-fair-official-v1",
  DUEL_FAIR_FREEFORM_V1: "duel-fair-freeform-v1",
  DUEL_FAIR_FREEFORM_V2: "duel-fair-freeform-v2",
  SETTLEGRAPH_V2_NATIVE_V1: "settlegraph-v2-native-v1",
  GENERATED_OFFICIAL_SPIRAL_V1: "generated-official-spiral-v1",
  GENERATED_RANDOM_V1: "generated-random-v1"
});

export const GAME_MODES = Object.freeze({
  duel: Object.freeze({
    id: "duel",
    numPlayers: 2,
    rulesetId: "duel",
    boardSourceId: BOARD_SOURCE_IDS.DUEL_FAIR_OFFICIAL_V1
  }),
  "standard-3p": Object.freeze({
    id: "standard-3p",
    numPlayers: 3,
    rulesetId: "standard",
    boardSourceId: BOARD_SOURCE_IDS.GENERATED_OFFICIAL_SPIRAL_V1
  }),
  "standard-4p": Object.freeze({
    id: "standard-4p",
    numPlayers: 4,
    rulesetId: "standard",
    boardSourceId: BOARD_SOURCE_IDS.GENERATED_OFFICIAL_SPIRAL_V1
  })
});

export const resolveGameMode = (id) => {
  if (typeof id !== "string" || !Object.hasOwn(GAME_MODES, id)) throw new Error(`Unknown game mode: ${id}`);
  return GAME_MODES[id];
};

export const resolveDefaultGameModeId = (numPlayers) => {
  if (numPlayers === 2) return "duel";
  if (numPlayers === 3) return "standard-3p";
  if (numPlayers === 4) return "standard-4p";
  throw new Error("Games require 2, 3, or 4 players.");
};

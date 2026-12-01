import { extractScenarioState, validateScenarioSetupData } from "../../game-runtime/setup/devScenarios.js";
import { resolveGameMode } from "../../shared/gameModes.js";
import { invalidMatchRequest } from "./matchRequest.js";

const publicSetupOptions = new Set([
  "modeId", "rulesetId", "boardSourceId", "boardConfig", "gameSettings", "devScenarioState",
]);

const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);

export const resolveMatchCreationMode = ({ modeId, numPlayers = 2, setupData } = {}) => {
  const count = typeof numPlayers === "string" && /^[234]$/.test(numPlayers.trim())
    ? Number(numPlayers) : numPlayers;
  if (![2, 3, 4].includes(count)) throw invalidMatchRequest("Games require 2, 3, or 4 players.");
  if (setupData != null && (!isObject(setupData) || Object.keys(setupData).some(key => !publicSetupOptions.has(key)))) {
    throw invalidMatchRequest("Unsupported match setup options.");
  }
  for (const field of ["modeId", "rulesetId", "boardSourceId"]) {
    if (setupData?.[field] != null && typeof setupData[field] !== "string") {
      throw invalidMatchRequest(`Invalid ${field}.`);
    }
  }
  if (setupData?.boardConfig != null && !isObject(setupData.boardConfig)) {
    throw invalidMatchRequest("boardConfig must be an object.");
  }
  if (setupData?.devScenarioState != null && !extractScenarioState(setupData.devScenarioState)) {
    throw invalidMatchRequest("Invalid development scenario.");
  }
  const settings = setupData?.gameSettings;
  if (settings != null && (!isObject(settings) || Object.keys(settings).some(key => key !== "showYearOfPlentyBankCounts")
    || (settings.showYearOfPlentyBankCounts != null && typeof settings.showYearOfPlentyBankCounts !== "boolean"))) {
    throw invalidMatchRequest("Unsupported game settings.");
  }

  const requestedMode = modeId ?? setupData?.modeId;
  let creation = { numPlayers: count, setupData };
  if (requestedMode != null) {
    if (typeof requestedMode !== "string") throw invalidMatchRequest("Invalid game mode.");
    let mode;
    try {
      mode = resolveGameMode(requestedMode);
    } catch (error) {
      throw invalidMatchRequest(error.message);
    }
    creation = {
      numPlayers: mode.numPlayers,
      setupData: {
        ...setupData,
        modeId: mode.id,
        rulesetId: setupData?.rulesetId ?? mode.rulesetId,
        ...(setupData?.boardConfig == null
          ? { boardSourceId: setupData?.boardSourceId ?? mode.boardSourceId }
          : {}),
      },
    };
  }
  const issue = validateScenarioSetupData(creation.setupData, creation.numPlayers);
  if (issue) throw invalidMatchRequest(issue);
  return creation;
};

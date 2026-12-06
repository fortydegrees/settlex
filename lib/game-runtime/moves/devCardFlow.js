import { ResourceType } from "@settlehex/game-core";

export const DEV_CARD_CHOICE_STAGE = "devCardChoice";
export const ROAD_BUILDING_STAGE = "roadBuilding";

export const STANDARD_RESOURCE_TYPES = [
  ResourceType.WOOD,
  ResourceType.BRICK,
  ResourceType.SHEEP,
  ResourceType.WHEAT,
  ResourceType.ORE
];

const CHOICE_DEV_CARD_TYPES = new Set(["yearOfPlenty", "monopoly"]);

export const isChoiceDevCardType = (cardType) =>
  CHOICE_DEV_CARD_TYPES.has(cardType);

export const isDevCardChoiceStage = (ctx, playerID) =>
  ctx.activePlayers?.[playerID] === DEV_CARD_CHOICE_STAGE;

export const isRoadBuildingStage = (ctx, playerID) =>
  ctx.activePlayers?.[playerID] === ROAD_BUILDING_STAGE;

export const getDevCardReturnStage = (devPlay) =>
  devPlay?.startedFromStage === "preRoll" ? "preRoll" : "postRoll";

export const buildAutoYearOfPlentyPayload = (core, random, selected = []) => {
  const missing = 2 - selected.length;
  if (!missing) return selected;
  if (!core?.ruleset?.bank?.finite) {
    const shuffled = random?.Shuffle
      ? random.Shuffle(STANDARD_RESOURCE_TYPES)
      : STANDARD_RESOURCE_TYPES;
    return [...selected, ...shuffled.slice(0, missing)];
  }

  const available = [];
  for (const resource of STANDARD_RESOURCE_TYPES) {
    const count = (core.bank?.resources ?? []).filter(
      (entry) => entry === resource
    ).length;
    const reserved = selected.filter((entry) => entry === resource).length;
    for (let index = 0; index < Math.min(missing, count - reserved); index += 1) {
      available.push(resource);
    }
  }
  const shuffled = random?.Shuffle ? random.Shuffle(available) : available;
  return [...selected, ...shuffled.slice(0, missing)];
};

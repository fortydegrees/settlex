export const ResourceType = {
  WOOD: "Wood",
  BRICK: "Brick",
  SHEEP: "Sheep",
  WHEAT: "Wheat",
  ORE: "Ore",
  DESERT: "Desert",
  GOLD: "Gold",
  WATER: "Water",
  EMPTY: "Empty",
  ANY: "Any"
} as const;

export type Resource = (typeof ResourceType)[keyof typeof ResourceType];

export type Cost = Partial<Record<Resource, number>>;

export type DevCardType =
  | "knight"
  | "victoryPoint"
  | "roadBuilding"
  | "yearOfPlenty"
  | "monopoly";

export const TileTypes = {
  LAND: "Land",
  PORT: "Port",
  WATER: "Water",
  EMPTY: "Empty"
} as const;

export const STANDARD_RESOURCES = [
  ResourceType.WOOD,
  ResourceType.BRICK,
  ResourceType.SHEEP,
  ResourceType.WHEAT,
  ResourceType.ORE
];

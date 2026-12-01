export const SETTLEGRAPH_V2_PORT_PROJECTION_ID = "settlegraph-v2-native-ports-v1";

const SETTLEGRAPH_V2_PORT_LAYOUT = Object.freeze([
  Object.freeze({ coordinate: [1, 2, -3], direction: "NORTHEAST", nodes: [35, 36] }),
  Object.freeze({ coordinate: [2, 1, -3], direction: "NORTHWEST", nodes: [46, 52] }),
  Object.freeze({ coordinate: [3, -1, -2], direction: "NORTHEAST", nodes: [50, 51] }),
  Object.freeze({ coordinate: [3, -3, 0], direction: "EAST", nodes: [48, 49] }),
  Object.freeze({ coordinate: [1, -3, 2], direction: "SOUTHEAST", nodes: [40, 26] }),
  Object.freeze({ coordinate: [-1, -2, 3], direction: "SOUTHWEST", nodes: [16, 28] }),
  Object.freeze({ coordinate: [-2, -1, 3], direction: "SOUTHEAST", nodes: [2, 3] }),
  Object.freeze({ coordinate: [-3, 1, 2], direction: "SOUTHWEST", nodes: [5, 8] }),
  Object.freeze({ coordinate: [-3, 3, 0], direction: "WEST", nodes: [12, 13] })
]);

export const projectSettleGraphV2Ports = (tiles) => {
  const ports = tiles.filter(({ type }) => type === "Port");
  if (ports.length !== SETTLEGRAPH_V2_PORT_LAYOUT.length) {
    throw new Error(
      `SettleGraph V2 requires ${SETTLEGRAPH_V2_PORT_LAYOUT.length} ports; received ${ports.length}`
    );
  }
  let portIndex = 0;
  return tiles.map((entry) => {
    if (entry.type !== "Port") return entry;
    const layout = SETTLEGRAPH_V2_PORT_LAYOUT[portIndex];
    portIndex += 1;
    return {
      ...entry,
      coordinate: [...layout.coordinate],
      tile: {
        ...entry.tile,
        direction: layout.direction,
        nodes: [...layout.nodes]
      }
    };
  });
};

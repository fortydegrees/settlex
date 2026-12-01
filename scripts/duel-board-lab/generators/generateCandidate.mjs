import { BOARD_FAMILIES, GENERATOR_VERSIONS } from "../constants.mjs";
import { projectSettleGraphV2Ports } from "../../../lib/game-runtime/setup/settleGraphPorts.mjs";
import { generateFreeformRandom } from "./freeformRandom.mjs";
import { generateOfficialSpiral } from "./officialSpiral.mjs";

export { BOARD_FAMILIES } from "../constants.mjs";

export function generateCandidate({ family, seed }) {
  if (!Number.isInteger(seed)) throw new Error("seed must be an integer");

  if (family === BOARD_FAMILIES.OFFICIAL_SPIRAL) {
    return generateOfficialSpiral(seed);
  }

  if (family === BOARD_FAMILIES.FREEFORM_RANDOM) {
    return generateFreeformRandom(seed);
  }
  if (family === BOARD_FAMILIES.FREEFORM_NATIVE_PORTS) {
    return {
      family,
      generatorVersion: GENERATOR_VERSIONS[family],
      seed,
      tiles: projectSettleGraphV2Ports(generateFreeformRandom(seed).tiles)
    };
  }

  throw new Error(`Unknown board family: ${family}`);
}

// Persist this on the initial G so live restarts and raw archive reconstruction
// make the same deterministic decisions for the entire life of a match.
export const CURRENT_RUNTIME_VERSION = 1;

export function getRuntimeVersion(G) {
  if (G.runtimeVersion === undefined || G.runtimeVersion === 0) return 0;
  if (G.runtimeVersion === CURRENT_RUNTIME_VERSION) return CURRENT_RUNTIME_VERSION;
  throw new Error(`Unsupported game runtime version: ${G.runtimeVersion}`);
}

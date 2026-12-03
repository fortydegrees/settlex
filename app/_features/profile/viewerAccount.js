import { headers } from "next/headers";
import { getCurrentPlayer } from "../../../lib/server/players/getCurrentPlayer.js";

// The signed-in viewer's account id, or null. A profile page never fails
// because the session could not be read; it just renders the public view.
export const getViewerAccountId = async ({ loadCurrentPlayer = getCurrentPlayer, readHeaders = headers } = {}) => {
  try {
    const current = await loadCurrentPlayer({ headers: await readHeaders() });
    return current?.account?.id ?? null;
  } catch {
    return null;
  }
};

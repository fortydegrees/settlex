import { getLocalStorage, readBrowserStorage, writeBrowserStorage } from "../../../../lib/client/browserStorage";

const key = "settlehex:mobile-duel:confirmations";

export function readConfirmations(storage = getLocalStorage()) {
  let saved;
  try {
    saved = JSON.parse(readBrowserStorage(storage, key));
  } catch {
    // A missing or unreadable preference uses the one-tap defaults.
  }
  return {
    confirmPurchase: saved?.confirmPurchase === true,
    holdToEndTurn: saved?.holdToEndTurn === true,
  };
}

export function saveConfirmations(choices, storage = getLocalStorage()) {
  try {
    writeBrowserStorage(storage, key, JSON.stringify(choices));
  } catch {
    // The in-memory settings still apply for this session.
  }
}

import { headers } from "next/headers";
import { getSessionAccount } from "./getSessionAccount.js";

// A public page can still open if the account lookup is unavailable.
// Undefined lets its header retry in the browser, while null is a known signed-out viewer.
export async function getPageAccount() {
  try {
    return (await getSessionAccount({ headers: await headers() }))?.account ?? null;
  } catch {
    return undefined;
  }
}

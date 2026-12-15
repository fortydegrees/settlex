"use client";

// One browser page can hold more than one view of the signed-in account: the
// site header's account control, and page flows that create a guest on the
// spot (joining a lobby). Whoever changes the account says so here, and the
// others reload it, so the header never disagrees with the page under it.
const ACCOUNT_CHANGED_EVENT = "settlehex:account-changed";

// A mail link can open in a new tab. Share only a signal. The receiving
// tab always checks the session with the server, including on focus in
// browsers that block cross-tab messages.
function loginChannel() {
  try {
    return new BroadcastChannel("settlehex:login");
  } catch {
    return null;
  }
}

export function notifyLoginComplete() {
  const channel = loginChannel();
  channel?.postMessage("complete");
  channel?.close();
}

export function onLoginInAnotherTab(refresh) {
  const channel = loginChannel();
  channel?.addEventListener("message", refresh);
  window.addEventListener("focus", refresh);
  return () => {
    channel?.close();
    window.removeEventListener("focus", refresh);
  };
}

export function notifyAccountChanged(source = null) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(ACCOUNT_CHANGED_EVENT, { detail: { source } }));
}

// `listener(source)` runs for every change except the ones `self` announced.
export function subscribeAccountChanged(listener, self = null) {
  if (typeof window === "undefined") return () => {};
  const handle = (event) => {
    const source = event?.detail?.source ?? null;
    if (self && source === self) return;
    listener(source);
  };
  window.addEventListener(ACCOUNT_CHANGED_EVENT, handle);
  return () => window.removeEventListener(ACCOUNT_CHANGED_EVENT, handle);
}

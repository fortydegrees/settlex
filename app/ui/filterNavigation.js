// Only the latest filter navigation can restore the last displayed URL.
// All writes happen in browser events or effects.
let attempt = null;
let restoredHref = null;

export function beginFilterNavigation(from, to) {
  attempt = { from, to };
  restoredHref = null;
}

export function finishFilterNavigation(href) {
  if (!href || attempt?.to === href) attempt = null;
}

export function discardUnrelatedFilterNavigation(href) {
  if (attempt && href !== attempt.from && href !== attempt.to) attempt = null;
}

export function recoverFilterNavigation(href) {
  if (attempt?.to !== href) return null;
  const { from } = attempt;
  attempt = null;
  if (from === href) return null;
  restoredHref = from;
  return from;
}

export function takeFilterRecoveryNotice(href) {
  if (restoredHref !== href) return false;
  restoredHref = null;
  return true;
}

export const currentFilterHref = () => window.location.pathname + window.location.search;

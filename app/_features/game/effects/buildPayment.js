import { gsap } from "gsap";
import { isDocumentHidden } from "../../../../lib/client/visibility";
import { getActionLogRows } from "../feed/animatedGameLog";
import { createResourceFlight } from "./resourceFlight";

// Only the buyer has visible faces. Use the same committed action as the
// placement/reveal event, never a pickup, an affordability check or a hand diff.
export function getBuildPayment(G, playerId, action) {
  if (playerId == null || !action || String(playerId) !== String(action.playerId)) return null;
  const kind = action.pieceType ?? "devCard";
  const cost = G?.core?.ruleset?.buildCosts?.[kind];
  if (!cost || action.initialPlacement) return null;
  const type = kind === "devCard" ? "dev:buy" : `build:${kind}`;
  const rows = getActionLogRows(G.gameLog, type, kind === "devCard" ? action.cardType : undefined);
  const receipt = rows && G.gameLog.findLast(row => row.id === rows.actionId);
  if (!receipt || String(receipt.actorId) !== String(playerId) ||
      receipt.data?.free || receipt.data?.initialPlacement) return null;
  const placement = receipt.data?.edgeId ?? receipt.data?.nodeId;
  if (action.id != null && String(placement) !== String(action.id)) return null;
  return { playerId, kind, cost, id: receipt.id };
}

// The effects wrapper still presents the old hand at dispatch. Capture all
// origins before React closes the gaps. Icons share an origin for duplicates.
export function getPaymentFaces({ playerId, cost }, lookup = id => document.getElementById(id)) {
  const faces = [];
  for (const [resource, quantity] of Object.entries(cost)) {
    const slot = lookup(`p${playerId}-${resource}`);
    if (!slot) continue;
    const copies = slot.querySelectorAll("[data-resource-copy] img");
    const icon = copies.length ? null : slot.querySelector("img");
    for (let i = 0; i < quantity; i++) {
      const face = icon ?? copies[Math.max(0, copies.length - 1 - i)];
      const rect = face?.getBoundingClientRect();
      if (rect?.width && rect.height) faces.push({ resource, rect, card: copies.length ? face : null });
    }
  }
  return faces;
}

export function playBuildPayment(layer, payment, themeId) {
  if (!layer || !payment || isDocumentHidden() || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const target = document.querySelector(`[data-dock-action="${payment.kind}"]`)?.getBoundingClientRect();
  if (!target?.width || !target.height) return;
  const faces = getPaymentFaces(payment);
  const x = target.left + target.width / 2;
  const y = target.top + target.height / 2;
  faces.forEach(({ resource, rect, card }, index) => {
    const el = createResourceFlight({ layer, themeId, resource, size: rect });
    // An emptying group's Presence wrapper can retain its last face on exit.
    if (card) card.dataset.cardInFlight = "true";
    const remove = () => {
      el.remove();
      if (card) delete card.dataset.cardInFlight;
    };
    const delay = (faces.length - 1 - index) * .014;
    const startX = rect.left + rect.width / 2;
    const startY = rect.top + rect.height / 2;
    layer.appendChild(el);
    gsap.set(el, { x: startX, y: startY, xPercent: -50, yPercent: -50 });
    gsap.timeline({ delay, onComplete: remove, onInterrupt: remove })
      .to(el, { x, duration: .225, ease: "power1.inOut" }, 0)
      .to(el, { y, duration: .225, ease: "power1.out" }, 0)
      .to(el, { scale: .24, duration: .225, ease: "power1.in" }, 0)
      .to(el, { opacity: 0, duration: .09, ease: "power1.in" }, .135);
  });
}

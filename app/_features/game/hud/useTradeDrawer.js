import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { getTradeShortcut } from "./resourceActionSelection";
import {
  EMPTY_TRADE,
  canGiveResource,
  canReceiveResource,
  getBankStock,
  getGiveSlotIndexes,
  getMaritimeTradeResult,
  getShownTrade,
  getTradeDeltas,
  getTradePayload,
  getTradeRates,
  getTradeReceiveCapacity,
  giveResource,
  receiveResource,
  reconcileTrade,
  takeBackResource,
  unreceiveResource,
} from "./tradeSelection";

// A trade is not idempotent, so a confirmed trade stays pending until its
// result or a new revision arrives. This only covers a lost update.
export const TRADE_RESULT_TIMEOUT_MS = 4500;

// The open trade belongs to the game screen so the desktop and phone HUDs
// can exchange places without losing picks or submitting an in-flight trade twice.
export function useTradeDrawerDraft() {
  const [draft, setDraft] = useState(null);
  const [submission, setSubmission] = useState(null);

  useEffect(() => {
    // A rejected move sends no update, so a lost result frees the trade for another attempt.
    if (!submission) return undefined;
    const id = setTimeout(() => setSubmission(null), TRADE_RESULT_TIMEOUT_MS);
    return () => clearTimeout(id);
  }, [submission]);

  return { draft, setDraft, submission, setSubmission };
}

export function useTradeDrawer({ action, core, coreTopology, log, hand, playerId, playFlight, captureTradeSlots }) {
  const { key, preset, openedAfterLogId, revision, blocked, onConfirm, onClose } = action ?? {};
  const { draft, setDraft, submission, setSubmission } = action?.draftState ?? {};
  const rates = useMemo(() => getTradeRates({ core, coreTopology, playerId }), [core, coreTopology, playerId]);
  const bank = useMemo(() => getBankStock(core), [core]);
  const lastAction = useRef(null);
  const renderedAction = useRef(null);
  const queuedFlights = useRef([]);

  // New give cards only exist after the render, so fly them in afterwards.
  useLayoutEffect(() => {
    const queued = queuedFlights.current;
    queuedFlights.current = [];
    queued.forEach(([resource, index]) => playFlight?.(resource, index));
  });

  // A new key (opening the drawer) starts from the preset hand card, if any.
  const base = draft && draft.key === key ? draft.trade
    : preset ? giveResource({ trade: EMPTY_TRADE, hand, rates, resource: preset }) : EMPTY_TRADE;
  const completed = action ? getMaritimeTradeResult(log ?? [], playerId, openedAfterLogId) : null;
  const active = Boolean(action && !completed);
  const submitted = submission?.key === key ? submission : null;
  const pending = Boolean(active && submitted && submitted.revision === revision);
  const trade = getShownTrade({
    draft: reconcileTrade({ trade: base, hand, rates, bank }),
    submitted: submitted?.trade,
    pending,
    completed,
  });
  const editable = active && !blocked && !pending && !action.cardsInFlight;
  const payload = getTradePayload({ trade, hand, rates, bank });
  const update = (next) => { if (next !== trade) setDraft({ key, trade: next }); };

  const view = action ? {
    kind: "trade", key, selecting: active, editable, pending, trade, rates, bank,
    capacity: getTradeReceiveCapacity(trade.give, rates),
    deltas: getTradeDeltas(trade),
    completed,
    canGive: (resource) => editable && canGiveResource({ trade, hand, rates, resource }),
    give: (resource) => {
      if (!editable) return;
      const next = giveResource({ trade, hand, rates, resource });
      if (next === trade) return;
      const already = trade.give.filter((card) => card === resource).length;
      getGiveSlotIndexes(next.give, resource, already)
        .forEach((index) => queuedFlights.current.push([resource, index]));
      update(next);
    },
    takeBack: (resource) => editable && update(takeBackResource({ trade, rates, resource })),
    canReceive: (resource) => editable && canReceiveResource({ trade, rates, bank, resource }),
    receive: (resource) => editable && update(receiveResource({ trade, rates, bank, resource })),
    unreceive: (resource) => editable && update(unreceiveResource({ trade, resource })),
    canConfirm: editable && payload !== undefined,
    confirm: () => {
      if (!editable || payload === undefined) return;
      setSubmission({ key, revision, trade });
      onConfirm(payload, captureTradeSlots?.());
    },
    close: () => onClose?.(),
  } : null;
  const current = active || action?.cardsInFlight ? view : null;
  renderedAction.current = current;
  // Keep the closing drawer mounted ("Traded") while commands are disabled.
  if (current || (view && lastAction.current?.key === key)) lastAction.current = view;

  useEffect(() => {
    if (!editable) return undefined;
    const handleKey = (event) => {
      const live = renderedAction.current;
      const shortcut = getTradeShortcut(event, { canConfirm: live?.canConfirm });
      if (!shortcut || !live?.editable) return;
      event.preventDefault();
      if (shortcut === "close") live.close();
      else if (shortcut === "confirm") live.confirm();
      else if (shortcut === "return") live.takeBack(live.trade.give.at(-1));
      else live.give(shortcut);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [editable]);

  return { current, lastAction: lastAction.current };
}

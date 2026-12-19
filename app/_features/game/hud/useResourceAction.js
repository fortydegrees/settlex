import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  canSelectResource,
  countActionResources,
  getResourceActionCapacity,
  getResourceActionPayload,
  getResourceActionShortcut,
  reconcileResourceSelection,
  selectResource,
} from "./resourceActionSelection";

const EMPTY_CARDS = [];

function readSelection(storageKey) {
  if (!storageKey || typeof window === "undefined") return EMPTY_CARDS;
  try {
    const stored = JSON.parse(window.sessionStorage.getItem(storageKey));
    return Array.isArray(stored) ? stored : EMPTY_CARDS;
  } catch {
    return EMPTY_CARDS;
  }
}

function writeSelection(storageKey, cards) {
  if (!storageKey) return;
  try {
    if (cards.length) window.sessionStorage.setItem(storageKey, JSON.stringify(cards));
    else window.sessionStorage.removeItem(storageKey);
  } catch {
    // An unavailable browser store does not prevent a discard.
  }
}

export function useResourceActionDraft(key, storageKey, completed) {
  const [selection, setSelection] = useState(null);
  const saved = useMemo(() => readSelection(storageKey), [storageKey]);
  const cards = key && selection?.key === key ? selection.cards : saved;

  useEffect(() => {
    if (storageKey && completed) writeSelection(storageKey, EMPTY_CARDS);
  }, [completed, storageKey]);

  const update = (next) => {
    setSelection({ key, cards: next });
    writeSelection(storageKey, next);
  };
  return { cards, update };
}

// Keep taps responsive while the server records each choice. After an
// acknowledgement or reconnect, both HUDs read the owner's server copy.
export function useDevCardSelection(key, selection = EMPTY_CARDS, setSelection) {
  const [pending, setPending] = useState(null);
  const matches = pending?.cards.length === selection.length &&
    selection.every((card, index) => card === pending.cards[index]);
  const showPending = key && pending?.key === key && !matches;
  useEffect(() => {
    if (pending && !showPending) setPending(null);
  }, [pending, showPending]);
  return {
    cards: showPending ? pending.cards : selection,
    update(cards) {
      setPending({ key, cards });
      setSelection(cards);
    },
  };
}

export function useResourceAction({ action, core, hand, playFlight, captureDiscardSlots }) {
  const { key, kind, count, completed, cardsInFlight, onConfirm, blocked } = action ?? {};
  const localDraft = useResourceActionDraft(key, action?.storageKey, completed);
  const { cards: draft, update } = action?.draft ?? localDraft;
  const [seenDiscard, setSeenDiscard] = useState(null);
  const [playedTimeout, setPlayedTimeout] = useState(null);
  const [submission, setSubmission] = useState(null);
  const capacity = useMemo(() => getResourceActionCapacity({ kind, core, hand }), [kind, core, hand]);
  const chosen = reconcileResourceSelection(draft, capacity, count ?? 0);
  const committed = completed?.cards ?? EMPTY_CARDS;
  const sortedCommitted = countActionResources(committed);
  const sameSelection = draft.length === committed.length &&
    reconcileResourceSelection(draft, sortedCommitted, committed.length).length === draft.length;
  const completedCards = !completed?.forced && sameSelection ? draft : committed;
  const timeout = Boolean(completed?.forced && seenDiscard === key &&
    (playedTimeout?.key !== key || playedTimeout?.id !== completed.id));
  const active = Boolean(action && (!completed || cardsInFlight || timeout));
  const selecting = active && !completed && !cardsInFlight;
  const pending = Boolean(selecting && submission && submission.key === key && submission.revision === action.revision);
  const editable = selecting && !blocked && !pending;
  const cards = completed ? completedCards : chosen;
  const counts = countActionResources(cards);
  const payload = getResourceActionPayload(kind, chosen, count, capacity);
  const renderedAction = useRef(null);
  const lastAction = useRef(null);

  useEffect(() => {
    if (kind === "discard" && selecting) setSeenDiscard(key);
    else if (kind && kind !== "discard") setSeenDiscard(null);
  }, [key, kind, selecting]);

  useEffect(() => {
    // A rejected or lost packet leaves the action available for another attempt.
    if (!submission) return undefined;
    const id = setTimeout(() => setSubmission(null), 1000);
    return () => clearTimeout(id);
  }, [submission]);

  const pick = (resource, face) => {
    if (!editable) return;
    const next = selectResource({ kind, chosen, capacity, count, resource });
    if (next === chosen) return;
    if (kind === "discard") playFlight(resource, chosen.length, { face });
    update(next);
  };
  const putBack = (index) => {
    const resource = chosen[index];
    if (!editable || !resource) return;
    if (kind === "discard") playFlight(resource, index, { reverse: true });
    update(chosen.filter((_, position) => position !== index));
  };
  const confirm = () => {
    if (!editable || payload === undefined) return;
    setSubmission({ key, revision: action.revision });
    if (kind === "discard") onConfirm(payload, captureDiscardSlots());
    else onConfirm(payload);
  };
  const finishTimeout = useCallback(() => setPlayedTimeout({ key, id: completed?.id }), [key, completed?.id]);

  const view = action ? {
    key, kind, count, selecting, cards, timeout, effectId: action.effectId,
    editable, pending, pick, putBack, confirm, finishTimeout,
    bankCount: (resource) => action.showBankCounts && Number.isFinite(capacity[resource] ?? 0)
      ? capacity[resource] ?? 0 : null,
    canConfirm: editable && payload !== undefined,
    remaining: (resource) => (capacity[resource] ?? 0) - (counts[resource] ?? 0),
    selected: (resource) => counts[resource] ?? 0,
    canPick: (resource) => editable && canSelectResource({ kind, chosen, capacity, count, resource }),
  } : null;
  const current = active ? view : null;
  renderedAction.current = current;
  // Keep the disappearing surface mounted while disabling every command immediately.
  if (current || (view && lastAction.current?.key === key)) lastAction.current = view;

  useEffect(() => {
    if (kind !== "discard" || !editable) return undefined;
    const handleKey = (event) => {
      const shortcut = getResourceActionShortcut(event);
      const live = renderedAction.current;
      if (!shortcut || !live?.editable) return;
      event.preventDefault();
      if (shortcut === "return") live.putBack(live.cards.length - 1);
      else if (shortcut === "confirm") live.confirm();
      else live.pick(shortcut);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [editable, kind]);

  return { current, lastAction: lastAction.current };
}

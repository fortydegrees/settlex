# Bank trade drawer: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the bank and port trade window with a trade drawer that
rises from behind the hand, as designed in [maritime-trade.md](maritime-trade.md).

**Architecture:** A pure selection model (`tradeSelection.js`) owns every
rule: whole-rate gives, picks, take-backs, the payload. A hook
(`useTradeDrawer.js`) turns it into a view object with the same conventions
as `useResourceAction` (`selecting`, `editable`, `pending`, `confirm`).
`ResourceActionStrip` renders a third layout for `kind: "trade"`, and the hand
tiles gain a `tradeControl` prop, like `discardControl`. `GameScreen` swaps
the trade modal for a trade action object. No engine or server change.

**Tech Stack:** React 19 / Next, plain JS in `app/`, Vitest, Storybook,
`@settlehex/game-core` (`bestTradeRate`, `applyMaritimeTradeBatch`).

Design review canvas (private), page "v6 · Two centred rows":
https://claude.ai/artifact/NcX4XSpYq9a1fLmeM83Tr3

## Global Constraints

- Use pnpm. Do not create or update `package-lock.json`. No new dependencies or build tooling.
- No engine, runtime or server change: the move stays `maritimeTrade({ give, receive })`.
- No `Math.random()` or wall-clock behaviour in rules; UI timing uses the existing motion tokens.
- Focus rings are keyboard-only: use `settlehex-ui-focus` as the existing drawer does; a ring on click is a bug.
- Reuse existing components and tokens (`settlehex-hud-glass`, `resource-action-confirm`, `--settlehex-ui-*`); no new colour literals where a token exists.
- Tests protect behaviour (pure models, rendered components), not class names or copy (see `docs/agent/TESTING.md`).
- Own ports only: dev server 3246, Storybook 6146.
- Never deploy, never push without approval. Commit messages end with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Behaviour this plan must produce

From [maritime-trade.md](maritime-trade.md):

1. Tap Trade (dock) or a tradable hand card: the drawer opens. From a hand
   card it opens with that card's whole rate already given.
2. With the drawer open, lit hand cards show their rate (4:1 navy, port 3:1
   or 2:1 green); the rest dim. Outside the drawer the hand looks as today.
3. Tapping a lit hand card gives its whole rate. Tapping it again gives the
   rate again (trading twice). Tapping another lit card adds that kind.
4. The bank row lists every kind except those you give. Picking fills one
   receive per rate given; when full, a new pick replaces the last one.
   A finite bank's empty kinds show "0 left" and cannot be picked.
5. Picked bank cards drop 12px towards the hand with a green ↓; each give
   stack has a red ↑. Hand tags: red "−N", green "+N".
6. Tap a give stack to send that kind back; tap a picked bank card to unpick.
7. The square confirms only when valid. ×, Esc or Trade again close it.
8. After confirm: cards fly from the drawer (give to the bank, receive into the
   hand), the drawer says "Traded" and drops.

## File structure

| File | Change | Responsibility |
| --- | --- | --- |
| `app/_features/game/hud/tradeSelection.js` | Create | Pure rules of the drawer's selection |
| `app/_features/game/hud/__tests__/tradeSelection.test.js` | Create | Model tests, plus a contract test against the engine |
| `app/_features/game/hud/useTradeDrawer.js` | Create | Draft state, view object, keyboard, completion |
| `app/_features/game/hud/ResourceActionStrip.jsx` | Modify | `TradeLanes` layout for `kind: "trade"`; `captureTradeSlots` |
| `app/_features/game/hud/ResourceActionStrip.css` | Modify | Trade layout, arrows, tags, phone sizes |
| `app/_features/game/cards/CardIcon.js` | Modify | `tradeControl` prop (desktop hand tile) |
| `app/_features/game/cards/StackedResourceCount.js` | Modify | `tradeControl` prop (phone hand tile) |
| `app/_features/game/hud/PlayerActionContainer.js` | Modify | Mount the trade drawer; route hand taps |
| `app/_features/game/hud/MobilePlayerCockpit.js` | Modify | Same, for phone |
| `app/_features/game/effects/cardTransferPayloads.js` | Modify | Trade flights start from drawer slots |
| `app/_features/game/GameScreen.js` | Modify | Trade action object replaces the trade modal |
| `app/_features/game/dialogs/TradeDiscardModal.js` | Modify | Remove the trade mode |
| `app/_features/game/hud/ResourceActionStrip.stories.jsx` | Modify | Trade stories for every state |

---

### Task 1: Trade selection model

**Files:**
- Create: `app/_features/game/hud/tradeSelection.js`
- Test: `app/_features/game/hud/__tests__/tradeSelection.test.js`

**Interfaces:**
- Consumes: `bestTradeRate(core, coreTopology, playerId, resource)` from
  `@settlehex/game-core`; `countActionResources(cards)` from
  `./resourceActionSelection`; `STANDARD_RESOURCES` from `../../theme/gameAssets`.
- Produces (a trade draft is `{ give: Resource[], receive: Resource[] }`):
  - `EMPTY_TRADE`
  - `getTradeRates({ core, coreTopology, playerId }) → { [Resource]: number }`
  - `getBankStock(core) → { [Resource]: number } | null` (null: infinite bank)
  - `getTradeReceiveCapacity(give, rates) → number`
  - `canGiveResource({ trade, hand, rates, resource }) → boolean`
  - `giveResource({ trade, hand, rates, resource }) → trade`
  - `takeBackResource({ trade, rates, resource }) → trade`
  - `canReceiveResource({ trade, rates, bank, resource }) → boolean`
  - `receiveResource({ trade, rates, bank, resource }) → trade`
  - `unreceiveResource({ trade, resource }) → trade`
  - `reconcileTrade({ trade, hand, rates, bank }) → trade`
  - `getTradePayload({ trade, hand, rates, bank }) → { give, receive } | undefined`
  - `getTradeDeltas(trade) → { [Resource]: number }` (negative given, positive received)
  - `getMaritimeTradeResult(log, playerId, afterLogId) → { id, give, receive } | null`

- [ ] **Step 1: Write the failing tests**

```js
import { describe, expect, it } from "vitest";
import { applyMaritimeTradeBatch, buildTopology, createEmptyState } from "@settlehex/game-core";
import {
  EMPTY_TRADE,
  getTradeRates,
  canGiveResource,
  canReceiveResource,
  getMaritimeTradeResult,
  getTradeDeltas,
  getTradePayload,
  getTradeReceiveCapacity,
  giveResource,
  receiveResource,
  reconcileTrade,
  takeBackResource,
  unreceiveResource,
} from "../tradeSelection";

const rates = { Wood: 4, Brick: 4, Sheep: 2, Wheat: 4, Ore: 4 };
const hand = ["Wood", "Wood", "Wood", "Wood", "Wood", "Wood", "Wood", "Wood", "Sheep", "Sheep", "Ore"];
const give = (trade, resource) => giveResource({ trade, hand, rates, resource });
const pick = (trade, resource, bank = null) => receiveResource({ trade, rates, bank, resource });

describe("trade selection", () => {
  it("gives the whole rate in one tap and only while the hand covers it", () => {
    const once = give(EMPTY_TRADE, "Wood");
    expect(once.give).toEqual(["Wood", "Wood", "Wood", "Wood"]);
    const twice = give(once, "Wood");
    expect(twice.give).toHaveLength(8);
    expect(canGiveResource({ trade: twice, hand, rates, resource: "Wood" })).toBe(false);
    expect(give(twice, "Wood")).toBe(twice);
    expect(canGiveResource({ trade: EMPTY_TRADE, hand, rates, resource: "Ore" })).toBe(false);
  });

  it("adds a second kind instead of switching, and counts one pick per rate", () => {
    const trade = give(give(EMPTY_TRADE, "Wood"), "Sheep");
    expect(trade.give).toEqual(["Wood", "Wood", "Wood", "Wood", "Sheep", "Sheep"]);
    expect(getTradeReceiveCapacity(trade.give, rates)).toBe(2);
  });

  it("never offers a kind you give, and drops a pick when you start giving it", () => {
    const trade = pick(give(EMPTY_TRADE, "Wood"), "Sheep");
    expect(canReceiveResource({ trade, rates, bank: null, resource: "Wood" })).toBe(false);
    const nowGivingSheep = give(trade, "Sheep");
    expect(nowGivingSheep.receive).toEqual([]);
  });

  it("replaces the last pick when full and unpicks the tapped kind", () => {
    const trade = pick(give(EMPTY_TRADE, "Wood"), "Ore");
    expect(pick(trade, "Brick").receive).toEqual(["Brick"]);
    expect(unreceiveResource({ trade, resource: "Ore" }).receive).toEqual([]);
  });

  it("respects a finite bank's stock, counting earlier picks", () => {
    const bank = { Wood: 0, Brick: 1, Sheep: 0, Wheat: 0, Ore: 0 };
    const trade = give(give(EMPTY_TRADE, "Wood"), "Wood");
    expect(canReceiveResource({ trade, rates, bank, resource: "Ore" })).toBe(false);
    const one = pick(trade, "Brick", bank);
    expect(canReceiveResource({ trade: one, rates, bank, resource: "Brick" })).toBe(false);
  });

  it("takes a kind back and trims picks to the new capacity", () => {
    const trade = pick(pick(give(give(EMPTY_TRADE, "Wood"), "Sheep"), "Ore"), "Brick");
    const back = takeBackResource({ trade, rates, resource: "Sheep" });
    expect(back.give).toEqual(["Wood", "Wood", "Wood", "Wood"]);
    expect(back.receive).toEqual(["Ore"]);
  });

  it("drops gives the hand no longer covers", () => {
    const trade = pick(give(EMPTY_TRADE, "Wood"), "Ore");
    const smaller = reconcileTrade({ trade, hand: ["Wood", "Wood"], rates, bank: null });
    expect(smaller).toEqual(EMPTY_TRADE);
  });

  it("produces a payload only when every rate has its pick, and reports deltas", () => {
    const given = give(EMPTY_TRADE, "Wood");
    expect(getTradePayload({ trade: given, hand, rates, bank: null })).toBeUndefined();
    const ready = pick(given, "Ore");
    expect(getTradePayload({ trade: ready, hand, rates, bank: null })).toEqual({
      give: ["Wood", "Wood", "Wood", "Wood"], receive: ["Ore"],
    });
    expect(getTradeDeltas(ready)).toEqual({ Wood: -4, Ore: 1 });
  });

  it("builds payloads the engine accepts, for two kinds at once", () => {
    const core = createEmptyState(["0", "1"]);
    const topology = buildTopology([]);
    const engineRates = getTradeRates({ core, coreTopology: topology, playerId: "0" });
    core.playerStateById["0"].resources = [
      ...Array(engineRates.Wood).fill("Wood"),
      ...Array(engineRates.Wheat).fill("Wheat"),
    ];
    const engineHand = core.playerStateById["0"].resources;
    let trade = giveResource({ trade: EMPTY_TRADE, hand: engineHand, rates: engineRates, resource: "Wood" });
    trade = giveResource({ trade, hand: engineHand, rates: engineRates, resource: "Wheat" });
    trade = receiveResource({ trade, rates: engineRates, bank: null, resource: "Ore" });
    trade = receiveResource({ trade, rates: engineRates, bank: null, resource: "Brick" });
    const payload = getTradePayload({ trade, hand: engineHand, rates: engineRates, bank: null });
    expect(applyMaritimeTradeBatch(core, topology, "0", payload)).toEqual({ ok: true });
  });

  it("finds this player's trade logged after the drawer opened", () => {
    const log = [
      { id: 7, type: "trade:maritime", actorId: "0", data: { give: { Wood: 4 }, receive: { Ore: 1 } } },
      { id: 9, type: "trade:maritime", actorId: "1", data: { give: { Wheat: 4 }, receive: { Ore: 1 } } },
      { id: 11, type: "trade:maritime", actorId: "0", data: { give: { Sheep: 2 }, receive: { Brick: 1 } } },
    ];
    expect(getMaritimeTradeResult(log, "0", 7)).toEqual({ id: 11, give: { Sheep: 2 }, receive: { Brick: 1 } });
    expect(getMaritimeTradeResult(log, "0", 11)).toBeNull();
  });
});
```

If `createEmptyState` leaves the bank finite and empty, set
`core.ruleset = { ...core.ruleset, bank: { ...core.ruleset.bank, finite: false } }`
in the engine test, as `resourceActionSelection.test.js` does the other way.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm exec vitest run app/_features/game/hud/__tests__/tradeSelection.test.js`
Expected: FAIL, cannot resolve `../tradeSelection`.

- [ ] **Step 3: Write the model**

```js
import { bestTradeRate } from "@settlehex/game-core";
import { STANDARD_RESOURCES } from "../../theme/gameAssets";
import { countActionResources } from "./resourceActionSelection";

export const EMPTY_TRADE = Object.freeze({ give: [], receive: [] });

export function getTradeRates({ core, coreTopology, playerId }) {
  if (!core || !coreTopology || playerId == null) return {};
  return Object.fromEntries(
    STANDARD_RESOURCES.map((resource) => [resource, bestTradeRate(core, coreTopology, String(playerId), resource)])
  );
}

export function getBankStock(core) {
  return core?.ruleset?.bank?.finite ? countActionResources(core.bank?.resources ?? []) : null;
}

export function getTradeReceiveCapacity(give, rates) {
  return Object.entries(countActionResources(give)).reduce(
    (total, [resource, count]) => total + (rates[resource] > 0 ? Math.floor(count / rates[resource]) : 0),
    0
  );
}

export function canGiveResource({ trade, hand, rates, resource }) {
  const rate = rates[resource];
  if (!STANDARD_RESOURCES.includes(resource) || !(rate > 0)) return false;
  const held = countActionResources(hand)[resource] ?? 0;
  const given = countActionResources(trade.give)[resource] ?? 0;
  return held - given >= rate;
}

export function giveResource(selection) {
  const { trade, rates, resource } = selection;
  if (!canGiveResource(selection)) return trade;
  return {
    give: [...trade.give, ...Array(rates[resource]).fill(resource)],
    // You cannot receive a kind you give.
    receive: trade.receive.filter((card) => card !== resource),
  };
}

export function takeBackResource({ trade, rates, resource }) {
  if (!trade.give.includes(resource)) return trade;
  const give = trade.give.filter((card) => card !== resource);
  return { give, receive: trade.receive.slice(0, getTradeReceiveCapacity(give, rates)) };
}

function nextReceive({ trade, rates, bank, resource }) {
  if (!STANDARD_RESOURCES.includes(resource) || trade.give.includes(resource)) return null;
  const capacity = getTradeReceiveCapacity(trade.give, rates);
  if (capacity === 0) return null;
  // When every pick is used, a new pick replaces the last one.
  const kept = trade.receive.length < capacity ? trade.receive : trade.receive.slice(0, capacity - 1);
  if (bank && (bank[resource] ?? 0) <= (countActionResources(kept)[resource] ?? 0)) return null;
  return [...kept, resource];
}

export function canReceiveResource(selection) {
  return nextReceive(selection) !== null;
}

export function receiveResource(selection) {
  const receive = nextReceive(selection);
  return receive ? { ...selection.trade, receive } : selection.trade;
}

export function unreceiveResource({ trade, resource }) {
  const index = trade.receive.lastIndexOf(resource);
  if (index < 0) return trade;
  return { ...trade, receive: trade.receive.filter((_, position) => position !== index) };
}

export function reconcileTrade({ trade, hand, rates, bank }) {
  let next = EMPTY_TRADE;
  for (const [resource, count] of Object.entries(countActionResources(trade.give))) {
    const times = rates[resource] > 0 ? Math.floor(count / rates[resource]) : 0;
    for (let i = 0; i < times; i += 1) next = giveResource({ trade: next, hand, rates, resource });
  }
  for (const resource of trade.receive) next = receiveResource({ trade: next, rates, bank, resource });
  const unchanged = next.give.length === trade.give.length && next.receive.length === trade.receive.length;
  return unchanged ? trade : next;
}

export function getTradePayload({ trade, hand, rates, bank }) {
  const capacity = getTradeReceiveCapacity(trade.give, rates);
  if (capacity === 0 || trade.receive.length !== capacity) return undefined;
  const held = countActionResources(hand);
  const given = countActionResources(trade.give);
  for (const [resource, count] of Object.entries(given)) {
    if (count % rates[resource] !== 0 || (held[resource] ?? 0) < count) return undefined;
  }
  if (trade.receive.some((resource) => given[resource])) return undefined;
  if (bank) {
    const wanted = countActionResources(trade.receive);
    if (Object.entries(wanted).some(([resource, count]) => (bank[resource] ?? 0) < count)) return undefined;
  }
  return { give: [...trade.give], receive: [...trade.receive] };
}

export function getTradeDeltas(trade) {
  const deltas = {};
  for (const card of trade.give) deltas[card] = (deltas[card] ?? 0) - 1;
  for (const card of trade.receive) deltas[card] = (deltas[card] ?? 0) + 1;
  return deltas;
}

export function getMaritimeTradeResult(log = [], playerId, afterLogId = -Infinity) {
  const entry = log.findLast((row) => (
    row.type === "trade:maritime" && String(row.actorId) === String(playerId) && row.id > afterLogId
  ));
  return entry ? { id: entry.id, give: entry.data?.give ?? {}, receive: entry.data?.receive ?? {} } : null;
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm exec vitest run app/_features/game/hud/__tests__/tradeSelection.test.js`
Expected: PASS, 10 tests. The log is `G.gameLog`; `appendGameLog`
(`lib/game-runtime/log/gameLog.js`) gives each row `id = G.gameLogSeq`, so ids
only grow.

- [ ] **Step 5: Commit**

```bash
git add app/_features/game/hud/tradeSelection.js app/_features/game/hud/__tests__/tradeSelection.test.js
git commit -m "Add the bank trade drawer's selection model"
```

---

### Task 2: The trade drawer hook

**Files:**
- Create: `app/_features/game/hud/useTradeDrawer.js`
- Modify: `app/_features/game/hud/resourceActionSelection.js` (add `getTradeShortcut`)
- Test: `app/_features/game/hud/__tests__/resourceActionSelection.test.js`

**Interfaces:**
- Consumes: everything Task 1 produces; `getResourceActionShortcut(event)`.
- Produces:
  - `getTradeShortcut(event) → Resource | "return" | "confirm" | "close" | null`
  - `useTradeDrawer({ action, core, coreTopology, log, hand, playerId, playFlight, captureTradeSlots }) → { current, lastAction }`
  - `action` (built by `GameScreen`, Task 6):
    `{ key, preset, openedAfterLogId, revision, blocked, onConfirm(payload, slots), onClose() }`
  - The view (`current` / `lastAction`):
    `{ kind: "trade", key, selecting, editable, pending, trade, rates, bank, capacity, deltas,
       canGive(r), give(r), takeBack(r), canReceive(r), receive(r), unreceive(r),
       canConfirm, confirm(), close(), completed }`

- [ ] **Step 1: Write the failing shortcut test** (append to `resourceActionSelection.test.js`)

```js
it("maps trade shortcuts: numbers give, Backspace returns, Enter confirms, Escape closes", () => {
  expect(getTradeShortcut({ key: "1" })).toBe("Wood");
  expect(getTradeShortcut({ key: "Backspace" })).toBe("return");
  expect(getTradeShortcut({ key: "Enter" })).toBe("confirm");
  expect(getTradeShortcut({ key: "Escape" })).toBe("close");
  expect(getTradeShortcut({ key: "Escape", repeat: true })).toBeNull();
  expect(getTradeShortcut({ key: "Escape", target: { closest: () => true } })).toBeNull();
});
```

Add `getTradeShortcut` to the import at the top of the file.

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm exec vitest run app/_features/game/hud/__tests__/resourceActionSelection.test.js`
Expected: FAIL, `getTradeShortcut is not a function`.

- [ ] **Step 3: Add the shortcut helper** (in `resourceActionSelection.js`, after `getResourceActionShortcut`)

```js
export function getTradeShortcut(event) {
  if (event.key === "Escape") {
    if (event.defaultPrevented || event.repeat || event.isComposing) return null;
    if (event.target?.closest?.('input, textarea, select, [contenteditable], [role="dialog"], [role="alertdialog"]')) return null;
    return "close";
  }
  return getResourceActionShortcut(event);
}
```

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm exec vitest run app/_features/game/hud/__tests__/resourceActionSelection.test.js`
Expected: PASS.

- [ ] **Step 5: Write the hook**

```js
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { getTradeShortcut } from "./resourceActionSelection";
import {
  EMPTY_TRADE, canGiveResource, canReceiveResource, getBankStock, getMaritimeTradeResult,
  getTradeDeltas, getTradePayload, getTradeRates, getTradeReceiveCapacity, giveResource,
  receiveResource, reconcileTrade, takeBackResource, unreceiveResource,
} from "./tradeSelection";

export function useTradeDrawer({ action, core, coreTopology, log, hand, playerId, playFlight, captureTradeSlots }) {
  const { key, preset, openedAfterLogId, revision, blocked, onConfirm, onClose } = action ?? {};
  const rates = useMemo(() => getTradeRates({ core, coreTopology, playerId }), [core, coreTopology, playerId]);
  const bank = useMemo(() => getBankStock(core), [core]);
  const [draft, setDraft] = useState(null);
  const [submission, setSubmission] = useState(null);
  const lastAction = useRef(null);
  const renderedAction = useRef(null);
  const queuedFlights = useRef([]);

  // New give cards only exist after the render, so fly them in afterwards.
  useLayoutEffect(() => {
    const queued = queuedFlights.current;
    queuedFlights.current = [];
    queued.forEach(([resource, index]) => playFlight(resource, index));
  });

  // A new key (opening the drawer) starts from the preset hand card, if any.
  const base = draft?.key === key ? draft.trade
    : preset ? giveResource({ trade: EMPTY_TRADE, hand, rates, resource: preset }) : EMPTY_TRADE;
  const trade = reconcileTrade({ trade: base, hand, rates, bank });
  const completed = action ? getMaritimeTradeResult(log ?? [], playerId, openedAfterLogId) : null;
  const active = Boolean(action && !completed);
  const pending = Boolean(active && submission?.key === key && submission.revision === revision);
  const editable = active && !blocked && !pending;
  const payload = getTradePayload({ trade, hand, rates, bank });
  const update = (next) => { if (next !== trade) setDraft({ key, trade: next }); };

  useEffect(() => {
    // A rejected or lost packet leaves the trade available for another attempt.
    if (!submission) return undefined;
    const id = setTimeout(() => setSubmission(null), 1000);
    return () => clearTimeout(id);
  }, [submission]);

  const giveCount = trade.give.length;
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
      for (let i = 0; i < rates[resource]; i += 1) queuedFlights.current.push([resource, giveCount + i]);
      update(next);
    },
    takeBack: (resource) => editable && update(takeBackResource({ trade, rates, resource })),
    canReceive: (resource) => editable && canReceiveResource({ trade, rates, bank, resource }),
    receive: (resource) => editable && update(receiveResource({ trade, rates, bank, resource })),
    unreceive: (resource) => editable && update(unreceiveResource({ trade, resource })),
    canConfirm: editable && payload !== undefined,
    confirm: () => {
      if (!editable || payload === undefined) return;
      setSubmission({ key, revision });
      onConfirm(payload, captureTradeSlots());
    },
    close: () => onClose?.(),
  } : null;
  const current = active ? view : null;
  renderedAction.current = current;
  // Keep the closing drawer mounted ("Traded") while commands are disabled.
  if (current || (view && lastAction.current?.key === key)) lastAction.current = view;

  useEffect(() => {
    if (!editable) return undefined;
    const handleKey = (event) => {
      const shortcut = getTradeShortcut(event);
      const live = renderedAction.current;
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
```

Taking a kind back has no reverse flight in this plan: the stack leaves and
the hand count updates. Add one later with `playFlight(resource, index, true)`
if it feels abrupt.

`playFlight` aims at `[data-resource-action-slot="<index>"]`; in the trade
drawer that attribute sits on each give card's `<img>` (Task 3), numbered in
give order.

The hook stays thin on purpose: every rule it uses is tested in Task 1. Its
wiring is exercised by the Storybook play tests in Task 4.

- [ ] **Step 6: Run the game UI tests**

Run: `pnpm test:game-ui`
Expected: PASS (the hook is not mounted anywhere yet).

- [ ] **Step 7: Commit**

```bash
git add app/_features/game/hud/useTradeDrawer.js app/_features/game/hud/resourceActionSelection.js app/_features/game/hud/__tests__/resourceActionSelection.test.js
git commit -m "Add the trade drawer hook and its keyboard shortcuts"
```

---

### Task 3: The drawer layout and the hand tiles

**Files:**
- Modify: `app/_features/game/hud/ResourceActionStrip.jsx`
- Modify: `app/_features/game/hud/ResourceActionStrip.css`
- Modify: `app/_features/game/cards/CardIcon.js`
- Modify: `app/_features/game/cards/StackedResourceCount.js`

**Interfaces:**
- Consumes: the view from Task 2.
- Produces:
  - `ResourceActionStrip` renders the trade layout when `action.kind === "trade"`.
  - `useResourceActionFlight(themeId)` also returns
    `captureTradeSlots() → Array<{ resource, side: "give" | "receive", face, rect }>`.
  - `CardIcon` and `StackedResourceCount` accept
    `tradeControl: { enabled, rate, delta } | undefined`. With it they render
    a button carrying `data-resource-action-hand={resource}` and a tag: the
    rate (`delta === 0`) or the signed delta.

- [ ] **Step 1: Add `captureTradeSlots`** inside `useResourceActionFlight`, next to `captureDiscardSlots`, and return it

```js
const captureTradeSlots = () => {
  for (const { animation } of flights.current.values()) animation.finish();
  const hud = flightLayer.current?.parentElement;
  const faces = hud?.querySelectorAll('.resource-action-strip[data-open="true"] img[data-trade-resource]');
  return Array.from(faces ?? [], (face) => ({
    resource: face.dataset.tradeResource,
    side: face.dataset.tradeSide,
    face,
    rect: (({ left, top, width, height }) => ({ left, top, width, height }))(face.getBoundingClientRect()),
  }));
};
// ...
return { flightLayer, playFlight, captureDiscardSlots, captureTradeSlots };
```

- [ ] **Step 2: Add `TradeLanes` and the trade branch** in `ResourceActionStrip.jsx`

```jsx
function TradeCard({ resource, themeId, side, slot }) {
  const path = cardPath(resource);
  return (
    <img
      data-trade-resource={resource} data-trade-side={side}
      data-resource-action-slot={slot}
      src={getThemedSvgPath(themeId, path)} alt="" draggable={false}
      onError={(event) => handleThemeImageError(event, getClassicSvgPath(path))}
    />
  );
}

function TradeLanes({ action, active, themeId }) {
  const given = STANDARD_RESOURCES.filter((resource) => action.trade.give.includes(resource));
  const bankKinds = STANDARD_RESOURCES.filter((resource) => !given.includes(resource));
  let slot = 0;
  return (
    <div className="resource-action-trade">
      <span className="resource-action-trade-caption type-hud-card-copy">From the bank</span>
      <div className="resource-action-trade-bank">
        {bankKinds.map((resource) => {
          const picked = action.trade.receive.filter((card) => card === resource).length;
          const empty = action.bank && (action.bank[resource] ?? 0) === 0;
          const canPick = active && action.canReceive(resource);
          return (
            <button
              key={resource} type="button"
              className="resource-action-trade-pick settlehex-ui-focus rounded-small"
              data-picked={picked > 0 || undefined} data-empty={empty || undefined}
              data-waiting={action.trade.give.length === 0 || undefined}
              aria-pressed={picked > 0}
              aria-label={empty ? `${resource}, none left in the bank` : picked ? `Unpick ${resource.toLowerCase()}` : `Get ${resource.toLowerCase()}`}
              disabled={!active || !action.editable || (!picked && !canPick)}
              onClick={() => (picked ? action.unreceive(resource) : action.receive(resource))}
            >
              <TradeCard resource={resource} themeId={themeId} side={picked ? "receive" : "bank"} />
              {picked > 1 && <span className="resource-action-trade-count rounded-pill" aria-hidden="true">{picked}</span>}
              {empty && <span className="resource-action-trade-empty rounded-pill type-hud-card-copy" aria-hidden="true">0 left</span>}
              {picked > 0 && <span className="resource-action-trade-arrow" data-direction="in" aria-hidden="true"><ArrowDownIcon className="h-3.5 w-3.5" /></span>}
            </button>
          );
        })}
      </div>
      <div className="resource-action-trade-give">
        {given.length === 0 && <span className="resource-action-trade-slot rounded-small" aria-hidden="true" />}
        {given.map((resource) => {
          const cards = action.trade.give.filter((card) => card === resource);
          return (
            <button
              key={resource} type="button"
              className="resource-action-trade-stack settlehex-ui-focus rounded-small"
              aria-label={`Take back ${cards.length} ${resource.toLowerCase()}`}
              disabled={!active || !action.editable}
              onClick={() => action.takeBack(resource)}
            >
              {cards.map((card) => <TradeCard key={slot} resource={card} themeId={themeId} side="give" slot={slot++} />)}
              <span className="resource-action-trade-arrow" data-direction="out" aria-hidden="true"><ArrowUpIcon className="h-3.5 w-3.5" /></span>
              {action.editable && <span className="resource-action-remove rounded-pill" aria-hidden="true"><XMarkIcon className="h-4 w-4" /></span>}
            </button>
          );
        })}
      </div>
      <span className="resource-action-trade-caption type-hud-card-copy">{tradeGiveCaption(action)}</span>
    </div>
  );
}
```

Import `ArrowDownIcon` and `ArrowUpIcon` from `@heroicons/react/24/solid`
(already a dependency). Add the copy helpers above the component:

```js
const plural = (count, resource) => `${count} ${resource.toLowerCase()}`;
const describeCards = (cards) => Object.entries(countActionResources(cards)).map(([resource, count]) => plural(count, resource)).join(" and ");

function tradeGiveCaption(action) {
  const kinds = STANDARD_RESOURCES.filter((resource) => action.trade.give.includes(resource));
  if (!kinds.length) return "You give";
  const rates = kinds.map((resource) => `${action.rates[resource] === 4 ? "bank" : `${resource.toLowerCase()} port`} ${action.rates[resource]}:1`);
  return `You give · ${rates.join(" and ")}`;
}

export function tradeHint(action) {
  if (!action.trade.give.length) return "Tap a lit card in your hand";
  if (action.trade.receive.length < action.capacity) return action.capacity > 1 ? `Now tap ${action.capacity} cards you want` : "Now tap the card you want";
  return `${describeCards(action.trade.give)} for ${describeCards(action.trade.receive)}`;
}
```

A 3:1 rate comes from a generic port: label it "port 3:1" (not a resource
port). Check `rates[resource] === state.ruleset.tradeRates.genericPort` if the
ruleset can make the two port rates equal.

In `ResourceActionStrip`, branch on `action.kind === "trade"`: title "Trade" /
"Traded" (`!action.selecting`), subtitle `tradeHint(action)`, body
`<TradeLanes>`, confirm `aria-label` "Confirm trade" / "Cards traded", and a
close button for the × (`aria-label="Close trade"`, `onClick={action.close}`,
`className="resource-action-trade-close settlehex-ui-focus rounded-pill"`).
Set `data-kind="trade"` on both wrappers so the CSS can lay it out.

- [ ] **Step 3: Add the hand tile support** (`CardIcon.js`; mirror in `StackedResourceCount.js`)

```jsx
// props: ..., tradeControl
const isInteractive = Boolean(onResourceClick || discardControl || tradeControl);
const tradeTag = tradeControl && (tradeControl.delta
  ? `${tradeControl.delta > 0 ? "+" : "−"}${Math.abs(tradeControl.delta)}`
  : tradeControl.enabled ? `${tradeControl.rate}:1` : null);
// on the button:
//   disabled={discardControl ? !discardControl.enabled : tradeControl ? !tradeControl.enabled && !tradeControl.delta : undefined}
//   data-resource-action-hand={discardControl || tradeControl ? resource : undefined}
//   data-trade-lit={tradeControl?.enabled || undefined}
//   aria-label={tradeControl ? `Give ${tradeControl.rate} ${resource.toLowerCase()}` : ...existing}
// inside the button:
{tradeTag && (
  <span
    className="resource-action-trade-tag rounded-pill type-hud-card-copy"
    data-tone={tradeControl.delta < 0 ? "out" : tradeControl.delta > 0 ? "in" : tradeControl.rate < 4 ? "port" : "bank"}
    aria-hidden="true"
  >{tradeTag}</span>
)}
```

A tile with a delta but no more to give stays visible and undimmed (it shows
"−4" over 0), and tapping it does nothing.

- [ ] **Step 4: Style it** (`ResourceActionStrip.css`, after the discard rules)

Sizes come from the design: desktop cards 56×76 with a 12px gap; phone cards
40px wide with an 8px gap; 36px (phone 30px) between the rows; picked card
`translateY(12px)` with a 3px white ring; arrow chips 26px round with a 2px
white border, 34px off the card; the square on the drawer's right edge; the ×
26px on the top-right corner, offset −11px. Body padding is equal on both
sides so the rows stay centred.

```css
.resource-action-strip[data-kind="trade"] { --trade-card-width: 56px; --trade-row-gap: 36px; }
.resource-action-trade { display: flex; flex-direction: column; align-items: center; padding-inline: 76px; }
.resource-action-trade-bank, .resource-action-trade-give { display: flex; justify-content: center; gap: var(--settlehex-ui-space-3); min-height: calc(var(--trade-card-width) * 76 / 56 + 20px); }
.resource-action-trade-give { margin-top: var(--trade-row-gap); gap: 22px; }
.resource-action-trade img { width: var(--trade-card-width); aspect-ratio: 56 / 76; }
.resource-action-trade-pick { position: relative; transition: transform var(--settlehex-ui-motion-selection) var(--settlehex-ui-motion-settle), opacity var(--settlehex-ui-motion-selection); }
.resource-action-trade-pick[data-waiting], .resource-action-trade-pick:disabled:not([data-picked]) { opacity: 0.45; }
.resource-action-trade-pick[data-picked] { transform: translateY(12px); }
.resource-action-trade-pick[data-picked] img { box-shadow: 0 0 0 3px #fff, 0 10px 18px rgb(15 23 42 / 0.4); }
.resource-action-trade-stack { position: relative; display: inline-flex; }
.resource-action-trade img[data-card-in-flight] { visibility: hidden; }
.resource-action-trade-stack img + img { margin-left: calc(14px - var(--trade-card-width)); }
.resource-action-trade-arrow { position: absolute; left: 50%; translate: -50% 0; display: grid; place-items: center; width: 26px; height: 26px; border: 2px solid #fff; border-radius: 999px; color: #fff; }
.resource-action-trade-arrow[data-direction="in"] { bottom: -34px; background: var(--settlehex-ui-surface-positive); }
.resource-action-trade-arrow[data-direction="out"] { top: -34px; background: var(--settlehex-ui-feedback-danger-marker); }
.resource-action-trade-tag[data-tone="out"] { background: var(--settlehex-ui-feedback-danger-marker); color: #fff; }
.resource-action-trade-tag[data-tone="in"], .resource-action-trade-tag[data-tone="port"] { background: var(--settlehex-ui-surface-positive); color: #fff; }
@media (max-width: 767px) {
  .resource-action-strip[data-kind="trade"] { --trade-card-width: 40px; --trade-row-gap: 30px; }
  .resource-action-trade { padding-inline: 58px; }
  .resource-action-trade-bank { gap: var(--settlehex-ui-space-2); }
  .resource-action-trade-stack img + img { margin-left: calc(10px - var(--trade-card-width)); }
}
```

Before keeping any literal (`#fff`, shadows), look for the matching token in
`docs/agent/DESIGN_SYSTEM.md` and the existing discard rules in this file, and
use it. Check that `--settlehex-ui-surface-positive` and
`--settlehex-ui-feedback-danger-marker` read as the green and red of the
design (canvas board "Change 5"); if not, use the confirm square's green
(`mobile-primary-turn-button--end-turn`) and the danger family's face. Match
the phone breakpoint to the one the discard drawer already uses in this file.

- [ ] **Step 5: Run lint and the UI policy checks**

Run: `pnpm lint`
Expected: PASS. A policy failure on a colour literal means: use the token.

- [ ] **Step 6: Commit**

```bash
git add app/_features/game/hud/ResourceActionStrip.jsx app/_features/game/hud/ResourceActionStrip.css app/_features/game/cards/CardIcon.js app/_features/game/cards/StackedResourceCount.js
git commit -m "Draw the bank trade drawer and the hand's trade tags"
```

---

### Task 4: Mount the drawer and add stories

**Files:**
- Modify: `app/_features/game/hud/PlayerActionContainer.js`
- Modify: `app/_features/game/hud/MobilePlayerCockpit.js`
- Modify: `app/_features/game/hud/ResourceActionStrip.stories.jsx`

**Interfaces:**
- Consumes: `useTradeDrawer` (Task 2), `captureTradeSlots`, `tradeControl` (Task 3).
- Produces: both containers accept a `tradeAction` prop (Task 2's `action`
  shape, or `null`).

- [ ] **Step 1: Desktop.** In `PlayerActionContainer.js`, after `useResourceAction`:

```js
const { flightLayer, playFlight, captureDiscardSlots, captureTradeSlots } = useResourceActionFlight(themeId);
const { current: liveTrade, lastAction: lastTrade } = useTradeDrawer({
  action: readOnly || liveResourceAction ? null : tradeAction,
  core: G.core, coreTopology: G.coreTopology, log: G.gameLog, hand: player.resources, playerId: player.id,
  playFlight, captureTradeSlots,
});
```

In the hand map, give trade priority while it is open:

```jsx
const tradeOpen = Boolean(liveTrade);
const canQuickTrade = !liveResourceAction && !tradeOpen && canQuickTradeResource(resource);
<CardIcon
  // ...existing props
  tradeControl={tradeOpen ? {
    enabled: liveTrade.canGive(resource),
    rate: liveTrade.rates[resource],
    delta: liveTrade.deltas[resource] ?? 0,
  } : undefined}
  onResourceClick={discardSelecting ? liveResourceAction.pick : tradeOpen ? liveTrade.give : canQuickTrade ? handleResourceClick : null}
/>
```

Render the trade drawer where the discard drawer renders, one at a time:

```jsx
{!readOnly && (liveTrade || (!liveResourceAction && lastTrade)
  ? <ResourceActionStrip current={liveTrade} lastAction={lastTrade} themeId={themeId} playFlight={playFlight} />
  : <ResourceActionStrip current={liveResourceAction} lastAction={lastAction} themeId={themeId} playFlight={playFlight} />)}
```

Set `data-trade-selecting={tradeOpen || undefined}` on the element that
carries `data-discard-selecting`, so CSS can dim unlit hand tiles
(`[data-trade-selecting] [data-resource-action-hand]:not([data-trade-lit])` at
the opacity the discard drawer uses for empty tiles).

- [ ] **Step 2: Phone.** Same in `MobilePlayerCockpit.js`: the hook with
  `action: readOnly || discard ? null : tradeAction`, `tradeControl` on
  `StackedResourceCount`, the same strip switch, and `canOpenDevTray` false
  while the trade drawer is open.

- [ ] **Step 3: Stories.** In `ResourceActionStrip.stories.jsx`, add a
  `TradeFixture` that renders `PlayerBar` with a `tradeAction` held in state:
  `onConfirm` appends a `trade:maritime` row to `G.gameLog` (bumping `G.gameLogSeq`) (so the drawer
  completes) and `onClose` sets it to null. Add one story per design state,
  each with a play test:

| Story | Setup | Play test |
| --- | --- | --- |
| `TradeOpen` | hand 4 wood, 2 sheep (sheep port) | wood and sheep tiles enabled; ore tile disabled |
| `TradeFromHandCard` | `preset: "Wood"` | give stack has 4 cards; Wood absent from the bank row |
| `TradeReady` | click Wood, then Ore | confirm enabled; Ore button `aria-pressed` |
| `TradeTwice` | 8 wood, click Wood twice, pick Brick and Ore | confirm enabled |
| `TradeTwoKinds` | click Wood, click Sheep, pick two | confirm enabled; both stacks present |
| `TradeTakeBack` | give Sheep, click its stack | stack gone; capacity back to 1 |
| `TradeEmptyBank` | finite bank without ore | Ore button disabled |
| `TradeDone` | confirm | `onConfirm` called with `{ give, receive }`; drawer title reads Traded, then unmounts |
| `TradePhone` | `viewport: settlehexPhone` (the existing phone viewport) | same as `TradeReady` |

Use `within(canvasElement).getByRole("button", { name: /get ore/i })` style
queries; these are accessible names, not CSS.

- [ ] **Step 4: Run Storybook and the play tests**

Run: `pnpm exec storybook dev -p 6146 --no-open`, open
`http://localhost:6146/?path=/story/composed-surfaces-gameplay-resource-action-strip--trade-ready`,
check every trade story against the canvas boards (centred rows, arrows,
tags, the picked card dropping, focus ring on keyboard only). Then run the
play tests the way `docs/agent/STORYBOOK.md` describes.
Expected: all stories render; play tests pass.

- [ ] **Step 5: Commit**

```bash
git add app/_features/game/hud/PlayerActionContainer.js app/_features/game/hud/MobilePlayerCockpit.js app/_features/game/hud/ResourceActionStrip.stories.jsx
git commit -m "Mount the bank trade drawer on desktop and phone"
```

---

### Task 5: Trade flights start from the drawer

**Files:**
- Modify: `app/_features/game/effects/cardTransferPayloads.js`
- Test: `app/_features/game/effects/__tests__/cardTransferPayloads.test.js`

**Interfaces:**
- Consumes: `captureTradeSlots()` output (Task 3).
- Produces: `buildMaritimeTradeTransfers(payload, submission?)`, where
  `submission = { effectId, slots }`. Given cards start at their drawer
  slot; received cards start at the picked bank card. The runner already
  starts any transfer with a `discardSlot` from that slot's rect.

- [ ] **Step 1: Write the failing test**

```js
it("starts a trade's cards from the drawer when the submission matches", () => {
  const payload = { effectId: "trade:maritime:0:turn-5:log-12", playerId: "0", give: ["Wood", "Wood", "Wood", "Wood"], receive: ["Ore"] };
  const slot = (resource, side) => ({ resource, side, face: {}, rect: { left: 1, top: 2, width: 56, height: 76 } });
  const slots = [...Array(4).fill(null).map(() => slot("Wood", "give")), slot("Ore", "receive")];
  const transfers = buildMaritimeTradeTransfers(payload, { effectId: payload.effectId, slots });
  expect(transfers.map((transfer) => transfer.discardSlot?.resource)).toEqual(["Wood", "Wood", "Wood", "Wood", "Ore"]);
  expect(buildMaritimeTradeTransfers(payload, { effectId: "other", slots }).some((transfer) => transfer.discardSlot)).toBe(false);
  expect(buildMaritimeTradeTransfers(payload).some((transfer) => transfer.discardSlot)).toBe(false);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm exec vitest run app/_features/game/effects/__tests__/cardTransferPayloads.test.js`
Expected: FAIL, `discardSlot` undefined on every transfer.

- [ ] **Step 3: Implement**

```js
export const buildMaritimeTradeTransfers = (payload, submission) => {
  const matches = submission?.effectId === payload.effectId;
  const give = matches ? submission.slots.filter((slot) => slot.side === "give") : [];
  const receive = matches ? submission.slots.filter((slot) => slot.side === "receive") : [];
  // Picked bank cards show once per kind; repeat that slot for each card of the kind.
  const receiveSlot = (resource) => receive.find((slot) => slot.resource === resource);
  const giveFrom = give.length === (payload.give ?? []).length;
  return [
    ...(payload.give ?? []).map((resource, index) => ({
      kind: "resource", resource, fromKind: "player", toKind: "bank",
      fromPlayerId: payload.playerId, hidden: false,
      ...(giveFrom && give[index]?.resource === resource ? { discardSlot: give[index] } : {}),
    })),
    ...(payload.receive ?? []).map((resource) => ({
      kind: "resource", resource, fromKind: "bank", toKind: "player",
      toPlayerId: payload.playerId, hidden: false,
      ...(receiveSlot(resource) ? { discardSlot: receiveSlot(resource) } : {}),
    })),
  ];
};
```

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm exec vitest run app/_features/game/effects/__tests__/cardTransferPayloads.test.js`
Expected: PASS, including the existing tests.

- [ ] **Step 5: Commit**

```bash
git add app/_features/game/effects/cardTransferPayloads.js app/_features/game/effects/__tests__/cardTransferPayloads.test.js
git commit -m "Fly traded cards from the trade drawer"
```

---

### Task 6: Wire GameScreen and retire the trade window

**Files:**
- Modify: `app/_features/game/GameScreen.js`
- Modify: `app/_features/game/dialogs/TradeDiscardModal.js`
- Modify: `app/_features/game/dialogs/TradeDiscardModal.stories.jsx`
- Modify: the file exporting `shouldResetTradeModal` (rename only)
- Test: that file's existing test

**Interfaces:**
- Consumes: `tradeAction` props (Task 4), `buildMaritimeTradeTransfers(payload, submission)` (Task 5).
- Produces: no new exports. `shouldResetTradeModal` becomes `shouldCloseTradeDrawer`
  with the same arguments (`showTradeModal` → `tradeOpen`).

- [ ] **Step 1: Rename the close rule and run its test**

Rename `shouldResetTradeModal` to `shouldCloseTradeDrawer` and its
`showTradeModal` argument to `tradeOpen`, in the helper, its test and
`GameScreen.js`. Run:
`pnpm exec vitest run app/_features/game --reporter=dot -t "trade"`
Expected: PASS.

- [ ] **Step 2: Replace the modal state with a drawer state** in `GameScreen.js`

```js
// replaces showTradeModal / tradePresetResource
const [tradeDrawer, setTradeDrawer] = useState(null); // { key, preset, openedAfterLogId }
const tradeLogId = useRef(0);
const closeTradeDrawer = useCallback(() => setTradeDrawer(null), []);

const handleTradeOpen = (resource) => {
  // Trade on the dock toggles the drawer; a hand card always opens it.
  if (tradeDrawer && resource == null) { closeTradeDrawer(); return; }
  const afterLogId = bgioProps.G.gameLogSeq ?? 0;
  tradeLogId.current += 1;
  setTradeDrawer({ key: `${matchID}:${playerID}:${turnNumber}:trade:${tradeLogId.current}`, preset: resource ?? null, openedAfterLogId: afterLogId });
};

const submittedTrade = useRef(null);
const handleTradeConfirm = (payload, slots) => {
  submittedTrade.current = slots?.length ? { turn: turnNumber, slots } : null;
  bgioProps.moves.maritimeTrade(payload);
};

const tradeAction = tradeDrawer && !shouldCloseTradeDrawerNow ? {
  ...tradeDrawer,
  revision: bgioProps._stateID,
  blocked: resourceActionBlocked,
  onConfirm: handleTradeConfirm,
  onClose: closeTradeDrawer,
} : null;
```

`shouldCloseTradeDrawerNow` is the renamed `shouldCloseTradeModal`
(`shouldCloseTradeDrawer({ tradeOpen: Boolean(tradeDrawer), ... })`). Keep
the effect that clears the state when it turns true, and every other place
that called `setShowTradeModal(false)` / `setTradePresetResource(null)` now
calls `closeTradeDrawer()`. Close the drawer once its trade has landed:

```js
useEffect(() => {
  if (tradeDrawer && getMaritimeTradeResult(bgioProps.G.gameLog ?? [], playerID, tradeDrawer.openedAfterLogId)) {
    // The drawer's own lastAction keeps "Traded" on screen while it drops.
    closeTradeDrawer();
  }
}, [closeTradeDrawer, bgioProps.G.gameLog, playerID, tradeDrawer]);
```

If closing here removes the "Traded" frame before the drop finishes (check in
Storybook and the sandbox), keep the state until the strip's exit animation
ends instead, as the discard drawer does with `lastAction`.

- [ ] **Step 3: Pass the drawer and use the drawer's slots for flights**

Pass `tradeAction={tradeAction}` to both `PlayerActionContainer` (desktop) and
`MobilePlayerCockpit` (phone), next to `resourceAction`. In the effect runner:

```js
if (event.type === "resource:maritime-trade") {
  const selection = submittedTrade.current;
  // The server builds the effect id, so match this seat's latest submission this turn.
  const ours = selection && selection.turn === turnNumber && String(payload.playerId) === String(playerID);
  if (ours) submittedTrade.current = null;
  runner({
    ...payload,
    transfers: buildMaritimeTradeTransfers(payload, ours ? { effectId: payload.effectId, slots: selection.slots } : null),
  });
  return;
}
```

The server builds the effect id (`trade:maritime:<player>:turn-<n>:log-<seq>`),
which the client cannot know in advance, so the match is on this seat's latest
submission this turn. An opponent's trade or a replay never uses the slots.

- [ ] **Step 4: Remove the trade window**

Delete the `mode="trade"` `LazyDialog` block from `GameScreen.js`. In
`TradeDiscardModal.js`, remove the trade branch (`isTrade`, `selectedReceive`,
`tradePresetResource`, the receive lane and the trade confirm path); the
dialog keeps serving the phone Year of Plenty and Monopoly picks. Remove the
trade stories from `TradeDiscardModal.stories.jsx`. Search for leftovers:

Run: `grep -rn "tradePresetResource\|showTradeModal\|mode=\"trade\"" app`
Expected: no matches.

- [ ] **Step 5: Run all game UI tests and lint**

Run: `pnpm test:game-ui && pnpm lint`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add app/_features/game
git commit -m "Open bank trades in the trade drawer and retire the trade window"
```

---

### Task 7: Verify in the real game

**Files:** none changed unless a check fails.

- [ ] **Step 1: Run the full check**

Run: `pnpm verify`
Expected: PASS.

- [ ] **Step 2: Play it in the sandbox** (`app/_features/dev/sandbox`, dev server on port 3246: `pnpm dev -p 3246`)

Check each, desktop (1440×900) and phone (390×844):

1. Trade on the dock opens the drawer; Trade again and × and Esc close it.
2. Tapping a tradable hand card with the drawer closed opens it with that card given.
3. Rate tags appear only while the drawer is open; unlit tiles dim.
4. Give wood, pick ore: ore drops with a green ↓; wood stack has a red ↑;
   hand shows red −4 and green +1.
5. Trading twice, two kinds, a port's 2:1, an empty finite bank.
6. Confirm: wood flies from the drawer to the bank, ore from the drawer to the
   hand; "Traded" shows; the drawer drops; the log reads as today.
7. Building, ending the turn or a discard while open closes the drawer.
8. Keyboard: 1–5 give, Backspace takes back, Enter confirms, Esc closes;
   focus rings show on Tab only, never on click.
9. Reduced motion: no flights; state still updates.

- [ ] **Step 3: Record it**

Add a line to `docs/agent/PROJECT_RECORD.md`: bank and port trades moved
from `TradeDiscardModal` to a trade mode of the resource-action drawer
(`useTradeDrawer`, `tradeSelection.js`). Update the status line of
`docs/design/maritime-trade.md` to "built". Run
`node scripts/write-docs-index.mjs`.

```bash
git add docs
git commit -m "Record the bank trade drawer"
```

## Self-review

- Behaviour 1 → Tasks 4 and 6. 2 → Task 3 (tags) and Task 4 (dim, `tradeControl`
  only while open). 3, 4, 6 → Task 1 (rules), Task 3 (taps). 5 → Task 3.
  7 → Task 2 (Esc, confirm), Task 6 (Trade toggles). 8 → Tasks 5 and 6.
- Names used across tasks: `tradeAction`, `useTradeDrawer`, `captureTradeSlots`,
  `tradeControl`, `getMaritimeTradeResult`, `shouldCloseTradeDrawer`,
  `buildMaritimeTradeTransfers(payload, submission)`.
- Known risks, each with its check: token
  colours (Task 3 Step 4), the "Traded" frame timing (Task 6 Step 2), and
  matching the server's effect id (Task 6 Step 3).

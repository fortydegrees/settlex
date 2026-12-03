# Trading in 3–4 player games (design proposal)

Status: parked, 3 December 2026 (v2, the trade drawer). Bank and port trades
come first: see [maritime-trade.md](maritime-trade.md), which supersedes the
bank and port parts of this doc. Nothing here is built. SettleHex is 1v1
today and Duel turns player trades off; this designs the trade UI ahead of
3–4 player games.

Review canvas (private, with desktop and phone mocks):
https://claude.ai/artifact/NcX4XSpYq9a1fLmeM83Tr3

## Summary

Trade is a **resource action**, like discard and Year of Plenty. The same blue
drawer rises from behind your hand: your hand tiles become pickers, cards fly
into slots, and a square check confirms. Bank, port and player trades all use
it, and the old trade modal goes.

The active player has one open offer at a time, sent to all opponents or a
chosen subset. Each opponent answers with Accept, Counter or Decline. The
answer shows as a pill under their opponent box and as a chip in the
offerer's drawer. The offerer then confirms one accepter or counter, and only
then do cards move.

This replaces an earlier version (v1, a "trade tray" that grew out of
`TradeDiscardModal`). David asked for trade to feel like the discard drawer
instead, so v1 is superseded. It stays on the canvas's "v1 · Tray" page for
comparison.

## Decisions

1. **One family, no modal.** Trade is a mode of `ResourceActionStrip`. It
   uses the same glass, slots, card flights (`useResourceActionFlight`),
   square confirm and Presence timing as discard and Year of Plenty. The
   trade mode of `TradeDiscardModal` retires.
2. **Two lanes.** The Give lane works like discard's slots: hand tiles become
   pickers, a tap flies a card into a slot, and a tap on the card (X badge)
   puts it back. The Want lane works like Year of Plenty's picker: a row of
   resource buttons with count badges.
3. **Bank stays three taps.** Tradable hand counts keep their rate tag (4:1,
   3:1, 2:1). Tapping one while the drawer is closed opens it with the whole
   rate already flying in. Pick what you want, and the Bank square fills green.
   Once the drawer is open, a tile tap adds one card.
4. **Two square confirms.** Offer (players) and Bank or Port (its label shows
   the best rate). Each fills green only when its path is valid. With player
   trades off (1v1 Duel), only Bank shows. Rejected: one square that switches
   meaning, which hides which trade you are about to make.
5. **Receiving is the same drawer.** An incoming offer opens the drawer
   already filled in. Your give cards are lifted from your hand (the tile shows
   "−1") and their cards sit in Get. Accept is the green square; Decline is the
   quiet square. Change any card and the offer becomes a counter: changed cards
   are tinted amber with "was N", and the squares become Back and Send.
6. **Answers in the drawer and on the seats.** After Offer, the offerer's
   drawer reshapes to "Offer out", with Edit and Withdraw squares and one chip
   per seat. Trade with Bo (accepted) is the green chip; a counter shows its
   terms with Take; declined is muted; thinking has a spinner. The same answer
   shows as a pill under each opponent box, like "Discarding 4" today.
7. **Rules unchanged from v1.** Only the active player offers. One open offer;
   editing re-sends it as a new revision and resets the answers. Accept, then
   the offerer confirms; an accepter may take back until then. The offer
   closes when the offerer's hand or phase changes or the turn ends. Everyone
   sees every answer. Only completed trades are logged.

## Layout with three opponents

- **Desktop (1440×900):** the three opponent boxes sit in one row at the top,
  in the real style: name tab, avatar with VP badge, player-tinted panel and a
  card-back stack with a count. The answer pill hangs under each box. The
  drawer rises from behind the local hand, as discard's does. Its title column
  holds "Trade" and a "To" row of avatar toggles (`ToggleButton`, all on by
  default).
- **Phone (390×844):** three compact opponent boxes replace today's single
  opponent box, with pills beneath. The cockpit is unchanged. The drawer is
  the phone discard drawer: centred, title on top, rising above the cockpit's
  player row. The "To" row uses 44px avatar toggles.

## Flows

| Who | State | Drawer |
| --- | --- | --- |
| Offerer | Compose | "Trade", To row, Give slots, Want picker, Offer and Bank squares |
| Offerer | Offer out | Terms, Edit and Withdraw squares, one answer chip per seat |
| Addressed seat | Incoming | "Mara offers", Give and Get cards, Accept (green) and Decline squares |
| Addressed seat | Accepted | Square shows a spinner, "Waiting for Mara"; Take back |
| Addressed seat | Counter | Changed cards tinted amber with "was N"; Back and Send squares |
| Everyone | Done | "Traded" while cards fly, as "Discarded" today; then the drawer drops |
| 1v1 Duel | Bank only | No To row or Offer square. This state can ship first |

## Interaction grammar mapping

| Element | Verb |
| --- | --- |
| Drawer rises from behind the hand | Open, discard's presence reveal |
| Cards fly from hand to Give and back | `useResourceActionFlight`, as discard |
| Compose ↔ answer chips, Edit | Reshape, 240ms, `ResizeRegion` |
| Seat answer pill appears | Arrive, 180ms, `Presence` |
| Pill changes state | `settlehex-ui-motion-arrive`, in place |
| Counts, badges | Update, `AnimatedCount` |
| Revised offer in the drawer | Update tint on changed cards |
| Recipient seats on and off | Select, `ToggleButton` |
| Waiting for the offerer | Wait, spinner in the square |
| Offer closes elsewhere | Close, the drawer drops behind the hand |
| Cards travel between seats | Game choreography, `cardTransfer` |

The confirms are the drawer's square buttons, as in discard: they fill green
only when ready. No heavy button: End turn stays the one heavy zone.

## Log and sound

- New log entry `trade:domestic` (actor, partner, give, receive):
  "Mara traded wheat, sheep with Bo for ore". Offers, edits, answers and
  withdrawals are not logged. Bank and port lines are unchanged.
- Sound (both new cues are already parked in
  `docs/agent/skills/settlehex-design/SOUND_DESIGN_GUIDE.md`):
  - Offer arrives or is revised: addressed seats only, interface layer,
    discard-class prompt; a two-note A→B lift that does not land.
  - Accept or counter arrives: offerer only; one short dry pluck on B, a grace
    note for a counter; answers within 300ms merge into one cue.
  - Decline, withdraw, expiry: silent.
  - Trade confirmed: everyone hears the existing card woosh; the two traders
    also get the trade-confirmed tick layered under it (glyph pattern).
  - Bank or port trade: unchanged.

## What the engine has today

- `applyPlayerTrade` in `game-core/src/rules/trading.ts` swaps cards
  atomically and checks `allowPlayerTrades` and both hands. No move calls it.
- `STANDARD_RULESET.allowPlayerTrades` is true; `DUEL_RULESET` sets it false.
  `lib/game-runtime/Game.js` already declares `minPlayers: 2, maxPlayers: 4`.
- The HAN reader (`game-core/src/notation/reader.ts`) already validates
  domestic trades (a distinct partner, disjoint resource types), and
  `notation/log.ts` emits `trade:domestic`. The encoder
  (`notation/settlehex.ts`) only maps `maritimeTrade`.
- The only trade move is `maritimeTrade` (`lib/game-runtime/moves/tradeMoves.js`),
  listed in `server/transport/clientMovePolicy.js` and
  `server/timers/TimerManager.js`.
- Discard already lets non-current seats act through boardgame.io stages,
  which is the pattern for answers.

## Engine and server prerequisites

1. Public offer state in G: id, revision, from, to, give, want, and per seat an
   answer (pending, accepted, declined, countered) with counter terms and the
   revision it answers.
2. Moves: `offerTrade`, `withdrawTrade` (active player, after the roll, nothing
   pending); `answerTrade` accept, decline, counter, take back (addressed
   seats, through a stage); `confirmTrade(seat)` calling `applyPlayerTrade`.
   Deterministic, no wall clock.
3. Invalidation: any change to the offerer's hand or phase withdraws the offer;
   confirm re-checks both hands and the revision.
4. Server: the new moves in the client move policy; answers must not reset the
   active player's clock; a per-turn offer limit against spam.
5. Bots (`server/bots/`) answer offers, at least with a decline, so a table
   never waits on a bot.
6. `trade:domestic` log entry and game text, encoder mapping, replay timeline,
   and a player-trade card-transfer effect.

## Suggested build order

1. Trade drawer for bank and ports: a trade mode of `ResourceActionStrip` in
   1v1, retiring the trade mode of `TradeDiscardModal`. No engine change; can
   ship now.
2. Offer state and moves in game-core and the runtime, test first, behind
   `allowPlayerTrades`.
3. Server move policy, timers, offer limit, bot answers.
4. Log, notation, replay and card flight for `trade:domestic`.
5. 3–4 seat HUD layout (desktop seat row, phone seat strip). Needed for 3–4
   players with or without trading.
6. Desktop offers and answers: Offer square, To row, answer chips, seat
   pills, incoming offer, counter.
7. Phone drawer: the same states in the phone discard drawer, with three
   compact opponent boxes.
8. Sounds: audition the offer and answer cues, then wire them.

## Open questions

1. Can other seats propose a trade to the active player unprompted, or only
   counter? Proposed: only counter.
2. Log offers that closed with no trade? Proposed: no.
3. Should answers time out? Proposed: no timer; the offer closes when the turn
   moves on.
4. Does everyone see every answer, or only the offerer? Proposed: everyone.
5. Should tapping a 4:1 tile drop the whole rate in? Proposed: yes from a
   closed drawer; one card per tap once it is open.
6. Two squares (Offer, Bank) or one that switches? Proposed: two; each fills
   green only when valid.

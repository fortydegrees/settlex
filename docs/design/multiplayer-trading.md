# Trading in 3–4 player games (design proposal)

Status: proposal, 3 December 2026. Nothing here is built. SettleHex is 1v1
today and Duel turns player trades off; this designs the trade UI ahead of
3–4 player games.

Review canvas (private, with desktop and phone mocks):
https://claude.ai/artifact/NcX4XSpYq9a1fLmeM83Tr3

## Summary

Every trade happens in one **trade tray** above your own hand. The same
composer handles bank, port and player trades. The active player has one
open offer at a time, sent to all opponents or a chosen subset. Each opponent
answers with Accept, Counter or Decline; the answer shows as a pill on their
seat and as a row in the offerer's tray. The offerer then confirms one
accepter or counter, and only then do cards move.

## Decisions

1. **A tray, not a dialog.** The tray docks above the local player bar
   (desktop) or rises as a bottom sheet over the dock (phone, like the discard
   drawer). It never covers the opponent seats, so answers can be read on the
   seats while the terms stay in view. Rejected: the centred
   `TradeDiscardModal`, which hides who is answering and blocks the board.
2. **One composer, two ways out.** Bank, port and player trades share the
   "You give" and "You want" rows. The bank button lights, and becomes the
   primary button, only when the rate fits exactly; its label follows the best
   rate (Bank 4:1, Port 3:1, a resource port 2:1). Tapping a tradable count in
   the HUD opens the tray with the give side preset at the rate, as today, so
   a bank trade stays three steps: tap count, tap wanted resource, Enter.
   Rejected: Bank and Players tabs, which add a step to the most frequent path.
3. **Only the active player offers.** Others accept, counter or decline. A
   counter is the same composer, prefilled from the offer, locked to the
   offerer, with changed cells marked. One negotiation per turn, not a market.
4. **Accept, then confirm.** An accept is a promise; the offerer picks which
   accepter to trade with. Every answer carries the offer's revision, so a
   stale accept after an edit is refused. An accepter may take back their
   accept until the offerer confirms. Rejected: first accept wins, which turns
   trading into a click race and punishes slow connections.
5. **One open offer.** Editing re-sends the offer as a new revision and resets
   the answers to Thinking. Trading with one seat closes the offer for the
   others. The offer closes when the offerer's hand or phase changes (a build,
   a bank trade, a development card, the robber) or the turn ends.
6. **Answers live on the seats.** Each opponent bar grows a status pill:
   Thinking (spinner), Accepted, Counter, Declined; the offerer's bar shows
   Offering. Pills use `Presence` to arrive and swap in place. Everyone sees
   every answer, as at a real table.
7. **Quiet log, personal sound.** Only completed trades are logged. The
   offer cue plays only for addressed seats; the offerer hears one pluck per
   accept or counter; declines are silent.

## Layout with three opponents

- **Desktop (1440×900):** the three opponent bars sit in one row at the top
  (today's `topOpponents` row) in a compact variant: avatar with VP badge, name,
  resource and development card counts. The answer pill hangs under each bar.
  The board stays central, the log stays right, and the tray (about 680px
  wide) sits between the board and the local player bar.
- **Phone (390×844):** today's phone layout shows a single opponent. It becomes
  a three-seat strip of compact chips (avatar, name, VP, card count) with
  answer pills beneath. The cockpit is unchanged. The compose and answer
  sheets cover the dock; an incoming offer peeks above the cockpit and only
  expands to a full sheet for Counter.
- **Phone composer:** five 44px-plus cells per row do not leave room for
  steppers, so cells are tap-to-add with a count badge that takes one back.

## Flows

| Who | State | Surface |
| --- | --- | --- |
| Offerer | Compose | Tray: give and want rows, "Offer to" seat toggles (`ToggleButton`, all on by default), Bank button, Offer button |
| Offerer | Waiting and answers | Tray reshapes to "Your offer" with the terms, Edit and Withdraw, and one row per seat: Trade with (accepted), Take counter or Decline (counter), muted (declined), spinner (thinking) |
| Addressed seat | Incoming | Card in the tray slot: who offers, "You give" with "You have N", "You get", who else accepted, Decline, Counter, Accept. Accept is disabled with a reason when the hand cannot cover it |
| Addressed seat | Accepted | Card shows "Waiting for Mara to choose" with a pending `Button`, and Take back |
| Addressed seat | Counter | The composer, prefilled and locked to the offerer, changed cells tinted amber with "was N" |
| Everyone | Done | Tray shows "Traded with Bo" for a moment while cards fly, then closes |
| 1v1 Duel | Bank only | No "Offer to" row or Offer button. This state can ship first |

## Interaction grammar mapping

| Element | Verb |
| --- | --- |
| Tray opens from the Trade dock card or a tapped count | Open, 220ms |
| Compose ↔ answer list, Edit | Reshape, 240ms, `ResizeRegion` |
| Seat pill appears / changes | Arrive, 180ms, `Presence`; swap with `settlehex-ui-motion-arrive` |
| Counts, badges, steppers | Update, `AnimatedCount` |
| Revised incoming offer | Update tint on changed cells |
| Recipient seats | Select, `ToggleButton` |
| Waiting for the offerer | Wait, `Button` `pending` |
| Offer closes elsewhere | Close, 160ms, collapse |
| Cards travel between seats | Game choreography, `cardTransfer` |

Buttons: Offer, Trade with, Accept and Send counter are solid primary; Bank is
solid secondary until the rate fits, then primary; Counter is solid secondary;
Decline, Edit, Withdraw, Take back and Back are ghost. No heavy button: End
turn stays the one heavy zone.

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

1. Unified tray for bank and ports, replacing the trade mode of
   `TradeDiscardModal` in 1v1. No engine change; can ship now.
2. Offer state and moves in game-core and the runtime, test first, behind
   `allowPlayerTrades`.
3. Server move policy, timers, offer limit, bot answers.
4. Log, notation, replay and card flight for `trade:domestic`.
5. 3–4 seat HUD layout (desktop seat row, phone seat strip). Needed for 3–4
   players with or without trading.
6. Desktop offers and answers: compose, seat pills, answer rows, incoming
   card, counter.
7. Phone sheets.
8. Sounds: audition the offer and answer cues, then wire them.

## Open questions

1. Can other seats propose a trade to the active player unprompted, or only
   counter? Proposed: only counter.
2. Log offers that closed with no trade? Proposed: no.
3. Should answers time out? Proposed: no timer; the offer closes when the turn
   moves on.
4. Does everyone see every answer, or only the offerer? Proposed: everyone.
5. Phone: tap-to-add cells instead of the desktop steppers? Proposed: yes.
6. Bank as the primary button whenever the rate fits, even with player trades
   on? Proposed: yes, so the frequent path stays fastest.

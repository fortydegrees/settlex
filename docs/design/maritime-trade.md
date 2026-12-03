# Bank and port trades (design proposal)

Status: proposal, 3 December 2026. Nothing here is built. It covers maritime
trade (bank and ports) in today's 1v1 games only. Trading between players is
parked in [multiplayer-trading.md](multiplayer-trading.md).

Review canvas (private), page "v3 · Bank & port trade":
https://claude.ai/artifact/NcX4XSpYq9a1fLmeM83Tr3

## Summary

The trade window (`TradeDiscardModal` in trade mode) goes. A bank or port
trade uses the same blue drawer as discard and Year of Plenty, rising from
behind your hand. The drawer reads left to right as one sentence:

> **you give** these cards → **you get** this card ✓

## The flow: four taps

1. **Tap Trade.** The drawer rises. Hand cards you have enough of light up
   with their rate tag; the rest dim. Title: "Trade". Hint: "Tap a lit card in
   your hand".
2. **Tap a lit card (wood).** The whole rate flies up in one tap: four wood
   cards stack in the Give slot, captioned "Bank 4:1". The hand tile shows
   "−4". The four other resources appear on the right as bank cards. Hint:
   "Now pick the card you want".
3. **Tap the card you want (ore).** It stands up with a tick and the others
   dim. The square turns green. Hint: "4 wood for 1 ore".
4. **Tap the green square** (or Enter). Wood goes to the bank, ore flies into
   your hand, the drawer says "Traded" and drops.

Shortcut, as today: with the drawer closed, tapping a tradable hand card opens
the drawer at step 2.

## Decisions

1. **Same family as discard.** A trade mode of `ResourceActionStrip`: same
   glass, card flights (`useResourceActionFlight`), square confirm and
   presence timing. No window over the board.
2. **Give first.** The drawer starts at your hand, where your attention
   already is, and matches the hand shortcut. Today's window asks "Receive"
   before "Give".
3. **The hand shows what you can trade.** Lit cards carry their rate: 4:1 in
   navy, a port's 3:1 or 2:1 in green. The rest dim. Nothing to learn first.
4. **One tap gives the whole rate.** No − and + steppers (today's window has
   20). Tapping the same card again trades twice (8 wood for 2 cards).
5. **Undo by tapping what you placed.** Tap the Give stack to send it back;
   tap another lit card to give that instead; tap another bank card to switch.
6. **One confirm.** The square check fills green only when the trade is
   valid. Close with the × on the drawer, Esc, or Trade again; nothing moves
   until the green square.
7. **Empty bank.** With a finite bank, a resource the bank has run out of is
   greyed with "0" and cannot be picked.

## Layout

- **Desktop:** the drawer sits above the player bar, about 640px wide, in one
  row: title and hint, Give stack, arrow, four bank cards, square.
- **Phone:** the phone discard drawer, centred above the cockpit's player row:
  title and hint on top, then the same row with smaller cards (34×46).

## Layout option: a tall drawer

David suggested a taller drawer with the bank's cards on top, since they come
from the board, and what you give underneath, next to your hand. The canvas
compares three versions at the same step:

- **A · Wide** (above): reads left to right like a sentence; covers the least
  of the board, but the bank's cards sit sideways.
- **B · Tall, with curved arrows:** the bank's cards are on top and yours are
  below. A pair of curved arrows beside the rows shows the swap: a fainter one
  going up to the bank, a white one coming down to you. Taller, so it covers
  more of the board.
- **C · Tall, no arrows:** the card flights do the arrows' job (wood flies up,
  ore flies down), but nothing shows direction before the first tap.

Proposed: B, with the arrows quiet and beside the cards rather than between
them, so a new player sees the swap before anything moves. C is the fallback
if the arrows feel busy in play. The flow, taps and rules are the same in all
three.

## Engine

No change. `maritimeTrade` already takes `{ give, receive }` batches, and
`getMaritimeTradeReceiveCount` and `bestTradeRate` already give the rate and
the number of cards to pick. The drawer offers a subset of what the move
accepts: one resource given per trade.

## Build

1. Add a trade mode to `ResourceActionStrip` (desktop and phone), driven by
   `bestTradeRate` and `getMaritimeTradeReceiveCount`.
2. Point the Trade dock card and the hand shortcut at it.
3. Remove the trade mode from `TradeDiscardModal`.
4. Regression tests for the selection state: whole-rate give, trading twice,
   switching give, empty-bank picks, confirm only when valid.

## Open questions

0. Wide drawer (A) or tall drawer (B with arrows, C without)? Proposed: B.
1. Rate tags on your hand: only while the drawer is open, or all turn?
   Proposed: only while it is open, plus on hover on desktop.
2. Trading twice by tapping the same card again: keep it? Proposed: yes; the
   engine already allows it.
3. Giving two kinds at once (4 wood + 2 sheep for 2 cards): today's window
   allows it. Proposed: drop it; tapping another lit card switches instead.
4. Want-first (tap ore, then pay): proposed not for now. Revisit after
   playtests.

# Bank and port trades (design proposal)

Status: proposal, 3 December 2026. Nothing here is built. It covers maritime
trade (bank and ports) in today's 1v1 games only. Trading between players is
parked in [multiplayer-trading.md](multiplayer-trading.md).

Review canvas (private), page "v4 · Bank trade, lined up" (earlier options on
"v3 · Bank trade options (A–C)"):
https://claude.ai/artifact/NcX4XSpYq9a1fLmeM83Tr3

## Summary

The trade window (`TradeDiscardModal` in trade mode) goes. A bank or port
trade uses the same blue drawer as discard and Year of Plenty. The drawer is
as wide as the player bar and sits on it, with **one column per resource,
lined up with your hand tiles**:

| Row | What it shows |
| --- | --- |
| Top | The bank's card for that resource |
| Middle | The cards you give of that resource |
| Bottom (the player bar) | Your hand tile, with its rate tag |

Cards only move up and down their own column: what you give rises from your
tile, what you get drops from the bank. That shows the direction of the trade,
so the drawer needs no arrows and little text. The green square sits to the
right, over the development cards; on phone it sits over the avatar.

## The flow: four taps

1. **Tap Trade.** The drawer rises. Hand cards you have enough of light up
   with their rate tag; the rest dim. Title: "Trade". Hint: "Tap a lit card in
   your hand".
   An empty slot waits above each lit card. The bank row shows all five
   cards, faint.
2. **Tap a lit card (wood).** The whole rate flies up in one tap: four wood
   stack in the slot above your wood tile, which shows "−4". The bank row
   wakes up, except wood: you can't get what you give. Hint: "Now tap the card
   you want".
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

- **Desktop:** the drawer is 798px, the width of the player bar: a row-label
  column over the avatar ("Bank", "You give"), five 104px columns over the
  five hand tiles, and the square over the development cards. Cards are
  56×76.
- **Phone:** the drawer is as wide as the cockpit's player row: the square
  over the avatar, five columns over the five tiles, cards 34×46, title and
  hint centred on top.

## How we got here

- **v3 A · Wide:** one row reading "give → get ✓". Clear, but the bank's cards
  sat to the side.
- **v3 B and C · Tall:** David suggested putting the bank's cards above,
  towards the board they come from. B added curved arrows; C relied on the
  card flights. David preferred tall, centred, without arrows.
- **v4 · Lined up:** tall, centred on the player bar, and aligned by column
  so the movement explains itself.

References David shared: Catan Universe (a fixed column per resource, bank
above player), Catan Console Edition (counters above and below one row) and
Colonist (picker, want and give areas). We kept the column idea and the empty
slot that shows where a card will go. Our bottom row is the real hand rather
than a copy of it, and the rate sits on the hand tile. We left out counters,
tabs and a window over the board, and copied no visuals.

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

1. Phone: the green square sits over the avatar, the one free spot in the
   cockpit row. OK there?
2. Rate tags on your hand: only while the drawer is open, or all turn?
   Proposed: only while it is open, plus on hover on desktop.
3. Trading twice by tapping the same card again: keep it? Proposed: yes; the
   stack shows 8.
4. Giving two kinds at once (4 wood + 2 sheep for 2 cards): today's window
   allows it. Proposed: drop it; tapping another lit card switches instead.
5. Want-first (tap ore, then pay): proposed not for now. Revisit after
   playtests.

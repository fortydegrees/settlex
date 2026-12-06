# Bank and port trades (design proposal)

Status: built on this branch (not yet released), 3 December 2026. The build
follows [maritime-trade-build-plan.md](maritime-trade-build-plan.md). It covers
maritime trade (bank and ports) in today's 1v1 games only. Trading between players is
parked in [multiplayer-trading.md](multiplayer-trading.md).

Review canvas (private), page "v6 · Two centred rows" (earlier rounds on the
v5 to v1 pages):
https://claude.ai/artifact/NcX4XSpYq9a1fLmeM83Tr3

## Summary

Trade is a drawer that rises from behind your hand, like discard. It has two
centred rows: the bank's cards on top, towards the board they come from, and
what you give underneath, just above your hand. The card you pick drops
towards you with a green arrow, and the cards you give carry a red arrow up.
One square confirms. Where it can, it behaves like today's trade window: you
can trade more than once and give more than one kind in one trade.

David chose this direction (A, "two centred rows") from four on the v5 page:

| | Direction | How it reads |
| --- | --- | --- |
| **A** | **Two centred rows (chosen)** | The bank's cards on top, what you give underneath |
| B | The exchange | Two big slots, "4 wood for ?", with a small bank picker below |
| C | Want first | Tap the card you want; the drawer lists the ways you can pay |
| D | Slim strip | Only the bank in the drawer; what you give lifts out of your hand tile |

## The flow: four taps

1. **Tap Trade.** The drawer rises. Title "Trade", hint "Tap a lit card in
   your hand". Hand cards you have enough of light up with their rate tag;
   the rest dim. The bank row shows its cards, faint, with an empty slot
   waiting below.
2. **Tap a lit card (wood).** The whole rate flies up in one tap: four wood
   fan out in the give row, under a red ↑ arrow, captioned "You give · bank
   4:1". Your wood tile's tag turns red, "−4". The bank row wakes up, without
   wood: you can't get what you give. Hint: "Now tap the card you want".
3. **Tap the card you want (ore).** It drops a little towards you, with a
   white ring and a green ↓ arrow under it; the other bank cards dim. Your ore
   tile shows a green "+1". The square turns green. Hint: "4 wood for 1 ore".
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
3. **Cards travel the way they will go.** The bank is above, nearer the
   board; what you give is just above your hand. Green ↓ marks what comes to
   you, red ↑ what leaves. Hand tags repeat it: red "−4", green "+1".
   Changed from an earlier draft in which the picked card lifted up with a
   tick (canvas board "Change 5").
4. **The hand shows what you can trade, while you trade.** With the drawer
   open, lit cards carry their rate: 4:1 in navy, a port's 3:1 or 2:1 in
   green. The rest dim. Outside the drawer the hand looks as it does today:
   no tags, and a tradable card opens the drawer when tapped.
5. **One tap gives the whole rate.** No − and + steppers (today's window has
   20), but the same reach: tapping the same card again trades twice (8 wood
   for 2 cards), and tapping another lit card adds it (4 wood + 2 sheep at a
   2:1 port for 2 cards). You pick one bank card per rate you give, and you
   can't pick a kind you are giving.
6. **Undo by tapping what you placed.** Tap a give stack to send that kind
   back to your hand; tap a picked bank card to put one back. If you have
   another pick available, the + on the selected card requests another of that kind.
7. **One confirm.** The square fills green only when the trade is valid.
   Close with the × on the drawer's corner or Esc; nothing moves until the
   green square.
8. **Empty bank.** With a finite bank, a resource the bank has run out of is
   greyed with "0 left" and cannot be picked.

## Layout

Everything is centred on the hand: title and hint, the "From the bank"
caption and row, then the give row and its caption. The square sits on the
drawer's right edge and the × on its top-right corner; the body is padded
equally on both sides so the rows stay centred.

- **Desktop:** cards 56×76; the drawer is the width of the player bar.
- **Phone:** cards 40px wide; the square is 52×50 at the right.

Like discard, the drawer takes the dock's place: the dock's buttons hide while
it is open and the drawer sits directly on the hand, at every width (David, 4
December). The drawer is two card rows tall, so on desktop it covers the lower edge of
the board while it is open. David accepted this on 3 December: the drawer is
open for a few seconds, and the cards stay full size.

## How we got here

- **v3 · Wide, then tall:** one row reading "give → get ✓" was clear, but the
  bank's cards sat to the side. David suggested putting them above, towards
  the board they come from.
- **v4 · Lined up:** one column per resource over the hand. Dropped: the
  drawer looked lopsided and mostly empty.
- **v5 · Four directions:** A to D, all centred. David picked A.
- **v6 · Two centred rows:** A in full, with David's arrows (green in, red
  out; Change 5). Then Change 6: David asked for it to work like today's
  window where it can, which settled the open questions on rate tags, trading
  twice and giving two kinds.

References David shared: Catan Universe (a fixed column per resource, bank
above player), Catan Console Edition (counters above and below one row) and
Colonist (picker, want and give areas). We kept the bank-above-player order
and the empty slot that shows where a card will go. Our bottom row is the real
hand rather than a copy of it, and the rate sits on the hand tile. We left out
counters, tabs and a window over the board, and copied no visuals.

## Engine

No change. `maritimeTrade` already takes `{ give, receive }` batches, and
`getMaritimeTradeReceiveCount` and `bestTradeRate` already give the rate and
the number of cards to pick, including for several kinds given at once. The
drawer adds one rule of its own: it doesn't offer a kind you are giving,
which the move would accept but which only swaps a card for itself.

## Build

1. Add a trade mode to `ResourceActionStrip` (desktop and phone), driven by
   `bestTradeRate` and `getMaritimeTradeReceiveCount`.
2. Point the Trade dock card and the hand shortcut at it.
3. Remove the trade mode from `TradeDiscardModal`.
4. Regression tests for the selection state: whole-rate give, trading twice,
   giving two kinds, taking back, no pick of a kind you give, empty-bank
   picks, confirm only when valid.

## Open questions

1. Want-first (tap ore, then pay): not for now. Revisit after playtests.

Settled on 3 December: the drawer may cover the lower board; rate tags show
only while trading; trading twice and giving two kinds both stay, as today.

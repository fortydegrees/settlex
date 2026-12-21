# Designing a SettleHex interaction

Start in the [component library](../../app/_features/dev/ui/ClarityLibrary.jsx).
Run `pnpm dev` and visit [the local library](http://localhost:3000/dev/ui/library),
or open [Start Here](http://localhost:6006/?path=/story/foundations-clarity-guide--start-here)
with `pnpm storybook`. Both render the same components. Actions in the library
are local simulations. Expand **Open individual stories** in Storybook for the
edge cases. The [catalogue](UI_CATALOG.md) identifies the implementation to reuse.
[DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) owns the styling and motion contracts.

## What should a player notice first?

The table feels like a place where people are already playing. Give the next
decision a clear face and let the board and identities do the storytelling.
Use 1440 × 900 as the desktop reference. At smaller sizes preserve the order
of decisions and space to play, even when the arrangement changes.

- **Home** — The board sets the scene. The mode buttons carry the decision.
  Heavy depth is a physical invitation to press. Save that depth for actions
  that start or advance play. One line of supporting copy can distinguish
  signing in, playing as a guest and sharing a link.
- **Account** — One task per dialog. Use **Log in** for entry and **Continue
  with …** for a chosen method. A new account is **Create account** or **Sign
  up**. When email codes are enabled, ranked entry uses the provider and code
  form. A password example is a configuration fallback. Never offer both
  forms just to demonstrate the options. Preserve entered values on failure.
- **Identity** — Treat the emoji and colour as a pair. Carry the same player
  through the picker, seat, log, invitation and result. The white seat keeps
  ivory artwork. Only its small feed text needs darker ink. Show an invitation
  avatar only from an occupied seat on a verified, open public duel.
- **Lobbies and profiles** — A room is about the seats and the rules.
  An empty room list can borrow the two settlements from matchmaking.
  Keep one Create lobby action. On a table of records use a quiet row wash
  plus an accessible label for the current player. Avoid repeating the same
  numbers in a sentence beneath a chart. Keep the period in its accessible name.
- **At the table** — Pick a lighter HUD surface and test over the board.
  The active row shows *where I am*. A gold trophy shows *who won*. A phase
  divider is a landmark. Keep all three meanings distinct when they coincide.
  Only a control needs a press face. Give the full result room to celebrate.

## Where should the message go?

Ask who needs to act, whether play can continue and what happens if the
message disappears. Use the smallest surface that still lets the player recover.

| Situation | Reuse | How it ends |
| --- | --- | --- |
| A tap worked and its effect is visible | The control itself. Select the swatch, update the counter or briefly show Copied on the same button. | The new state is the confirmation. Hold the label width. |
| A request is outstanding | `Button` with `pending` and a truthful label. Keep the surrounding layout stable. | Resolve, allow retry or show an explicit unconfirmed state. Prevent double submission. |
| One value or action failed | Field feedback, `InlineNotice`, `MatchAlertControl` or the failed chat item. | Keep the input and remedy together. Clear on correction or retry. |
| A normal event concerns the room | Lobby chat or the game log. Pressing Start with an empty seat or an unready guest posts a waiting message in chat. | Keep the seats and rules in place. No banner or toast. |
| The room or session needs attention | `StatusBanner overlay` in `PageFrame` for a failed request or rejoin. Use a quiet button inside it. | Let the player dismiss, retry or rejoin. Keep an actionable problem visible. |
| A whole section is empty, unavailable or cannot load | `PageState` in the vacant space. Retain usable data on a failed refresh and add a banner. | The content replaces it. Offer a retry when useful. |
| The player must choose or could forfeit | `Dialog` for a duel while playing a bot or an idle deadline. Use `AlertDialog` for a destructive confirmation such as resigning. | Spell out the consequence and the safe way back. Preserve non-dismissible rules for mandatory actions. |
| Confirmation after the originating surface disappears | Consider a toast only for a low-stakes result that is safe to miss and has no remaining home. | A short announcement without moving focus. Never make a transient message the only way to recover. |

There is no new toast system. For example, an exported replay after a share
sheet closes could merit one if there is no visible download state. First
check whether the platform or destination already confirms the action. Avoid
double announcements. See the [ARIA alert pattern](https://www.w3.org/WAI/ARIA/apg/patterns/alert/)
for attention and dismissal behaviour.

## Words, motion and acceptance

1. State the change in a sentence for yourself. Remove any sentence in the UI
   that repeats the heading, button, visible data or another message. Keep
   stakes, privacy, who is affected, and the consequence of leaving.
   **Off** describes the setting. **Enable** is the next action.
2. Choose the closest live example. Start with the shared owner. A switch
   changes a setting, a segmented control selects a value, tabs switch panels.
   Check keyboard focus, pressed and disabled states, pending, failure, retry
   and return. Include an empty state only where the data can actually be empty.
3. Watch entry, reversal and exit. A press belongs to the control, a reveal
   to the overlay, a size change to `ResizeRegion`. Use the shared
   [motion timings](DESIGN_SYSTEM.md#interaction-grammar-locked-3-december-2026).
   Keep moving counters, urgency and form feedback meaningful without waiting
   for an effect. A replay seek should never replay a live celebration.
4. Reduced motion keeps the information. Remove automatic travel, scaling,
   repeated decoration and delayed access. A brief opacity change can show
   continuity. The phone feed uses a stationary 120 ms fade, direct dragging
   remains under the player's control, and ordinary reduced dialogs resolve
   immediately. See [W3C guidance on interaction animation](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html).
5. In the actual surface try a long name, the white seat, short and narrow
   screens, a keyboard, reduced motion and a delayed server response. Check
   the neighbouring control and the caller's focus after close. Record what
   stayed instant and what still needs a device or live match.

When a feature introduces a genuinely reusable pattern, add one representative
example to the library, link to its detailed stories and record its owner in
the catalogue. Keep variants and failure permutations in those stories. The
library should stay quick to browse.

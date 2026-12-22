# SettleHex · v1 visual review

21 December 2026 · Local working copy with the postgame and replay work present.
The 1440 × 900 desktop game is the reference. Smaller sizes are test cases.
The findings below record the original pass, before the polish changes.
Use the [component library and decisions](UI_PATTERNS.md) for current guidance.

**Follow-up** · The local build now uses the small trophy, plain phase divider,
lighter white-seat ink, soft edge on white lettering, reduced phone feed travel,
briefer copy and a room status banner. Login examples distinguish the code flow
from the password fallback. The two discard labels remain under discussion.
The shared switches in settings and replay now use a deeper lime.

## Responsive handoff

Keep 1440 × 900 as the approved visual reference. The [phone 1v1 review](MOBILE_1V1_REVIEW.md)
covers the integrated game, touch controls and updated tablet layouts.
Repeat the [size checks](#reproduce-the-size-checks)
in the regular game, lobby and replay as well. The measurements below came
from the desktop review build, including the pending replay changes.

1. **Keep the board playable at intermediate sizes.** In the paid-builds
   sandbox, compare 768 × 1024 and 640 × 600 with the feed drawer open and closed.
   At 1024 × 768 and 1280 × 800 try `duel-full-hand` with both feeds open.
   Check 844 × 390 in landscape too. A clear board can still be too small
   to read or tap. Try placing a road, trading with a full hand and opening
   chat after rotation. Preserve the same available actions as desktop.
2. **Keep decisions reachable.** Check a ready host at 1280 × 720 and the
   profile editor at 375 × 667. Repeat with a long name, software keyboard,
   validation error and safe-area insets. When Start is pressed early the
   waiting message goes in chat. Check the host can see it when chat is
   below the fold. A failed request uses the banner above the room.
3. **Test live play and replay independently.** Check either side of each
   layout breakpoint. Try Log → Chat → close → reopen, then switch to
   replay, seek the winning event and open the replay tray. The phone feed
   already fades in place for 120 ms with reduced motion. Keep direct drag
   and verify the separate replay tray on its own.
4. **Try a real phone.** Check Safari with browser bars open and collapsed,
   keyboard dismissal, rotation, tap accuracy and early release versus a
   completed End Turn hold. A pointer simulation cannot settle these.

## Start a feature

Run `pnpm storybook` and open [Foundations → Clarity guide → Start Here](http://localhost:6006/?path=/story/foundations-clarity-guide--start-here).
Open Motion to try a search and cancel. In Controls edit the player, select white, switch resource
art, then select the last two log rows. Try the same sequence with Tab, Space
and Escape. The guide uses real components, local callbacks and a shortened
log. Its timing values come directly from [theme.cjs](../../app/ui/theme.cjs).

1. Find the closest journey below. Use the guide's links to open the component
   and its composed story. [UI catalog](UI_CATALOG.md) tracks code ownership.
2. Choose the surface, text role, action weight and state. Take colours, spacing
   and corners from the theme, materials from [globals.css](../../app/globals.css)
   and motion from the [interaction grammar](DESIGN_SYSTEM.md#interaction-grammar-locked-3-december-2026).
3. Give each meaningful new state an example in the owning story. Include a
   long name or real data, the quiet state, and any waiting, failure or retry.
   Add a link in [Clarity.stories.jsx](../../app/_features/dev/ui/Clarity.stories.jsx)
   only when a useful reference is missing.
4. Watch entry, exit, quick reversal, keyboard return and reduced motion.
   For server actions delay success and failure. For the HUD check the real
   board, including the other seat and replay where relevant. Follow
   [Testing](TESTING.md) for behaviour and state-flow changes.

## What belongs together

| Journey and owner | Keep | Cases to compare |
| --- | --- | --- |
| Home · `HomeTitleChrome`, `SiteHeader`, `HeavyButton` | Board first, light peripheral controls, deep play actions. Gold identifies the bot choice here. | Logged out, guest, two and three modes, finding a table, release disclosure |
| Account access · `AccountEntryModal`, `PasswordlessForm` | Provider marks, one email action, steady pending label and inline correction close to the input | Ranked entry, code, legacy password fallback, delayed rejection and retry |
| Identity · `IdentityModal`, `ProfileFields`, `AvatarEmojiPicker`, `SwatchPicker` | Name, emoji and colour update one recognisable avatar. Carry it into seats, log and result. | Browse, search, Back, unavailable colour, white name, short screen and Save |
| Site pages · `PageFrame`, profile, history, leaderboard | Consistent page title, shared account control, readable pale panes, aligned figures | Own profile, first page, long list, empty state, return |
| Lobby · `LobbyRoom`, seats, rule tiles and chat | Seat identity comes first, illustrated rules invite inspection, a ready table earns the lime action | Host waiting/ready, guest, full visitor, points popover, delayed message, retry, start failure |
| Search and recovery · `SearchingModal`, match alerts, confirmation dialogs | A compact wait with a clear way out. A retry stays near the problem. Red identifies a destructive commitment or failure. | Offer alerts, decline, unavailable, retry, reconnect, idle, resign |
| Play · `GameScreen`, `PlayerActionContainer`, `MobilePlayerCockpit`, `ResourceActionStrip` | More translucent HUD, dense counts and persistent hand. Reserve the clear table for play. | Trade and cancel, forced discard, Icons/Cards, menu, settings, rules, hold and early release |
| Feed · `GameLogPanel`, `ChatPanel`, `SelectableRow` | Player colour identifies the actor. Time dividers set context. A wash identifies the current event. Gold marks the outcome. | Setup, first roll, turns, replay seek, winning event, resignation, read-only and chat |
| Finish · `MatchResultCard`, `MatchStatsSheet`, `ReplayPanel` | Give the verdict, offer detail, then let the player inspect the same match. The warmer winning row and trophy carry through. | Ranked win/loss, finish into stats, Escape to replay, arrow keys, phone tray |

The third column is a reuse checklist. Evidence sampled on this pass is below.
Storybook fixtures cover additional states beyond those exercised here.

## Control checks

Each row names the route or Storybook example used. Desktop means 1440 × 900
and phone means 390 × 844 unless stated otherwise. Observations of still
states cover appearance only. A suggested change needs its own verification.

| Control and owner | Example and size | Observation | Follow-up |
| --- | --- | --- | --- |
| Play and utility actions · `HeavyButton`, `Button`, `IconButton`, `Tooltip` | `/`, Button → Button Family and Icon Buttons, desktop | Compared depths. Hovered, pressed and released Ranked. The 44 × 44 bell showed a label on hover and hid it on leave. | Retain the difference in depth. Test primary contrast on the hint and spinner too. |
| Fields and keyboard order · `Input`, `Select`, `FocusModality` | Fields and Selectors → Clarity Controls, Keyboard Focus → Pointer and Keyboard, desktop | Tab reached Match type after name and email. Changed to Private lobby. Tab skipped the disabled name and outlined the provider button. | Use this for field order. Check the first invalid field and assistive technology on a real form. |
| Authentication · `AccountEntryModal`, `EmailAuthModeToggle` | `/` with code login simulated, Account Entry → Create Account, Provider Error and Passwordless, desktop | Watched email feedback, Escape and reopen. In the password example, switching tabs back and forth changed the submit label but left Sign in over Create account. Provider failure and code entry inspected visually. | If the password fallback remains, match the title to the selected task. Verify real provider return separately. |
| Avatar, swatches and switches · `IdentityModal`, `SwatchPicker`, `Switch` | Edit Profile → Existing Profile, Clarity Guide → Start Here, desktop and phone | Changed emoji and colour, searched for fox, returned and saved a local name. The log reflected the new identity. Reversed an inline notice and toggled waiting. | Keep focus on return. Check the lightest names and short screens. |
| Menus and disclosures · `SystemAccountMenu`, `MetaDisclosure` | Account Menu → Saved Account Alerts Active and Homepage Title Chrome → Clarity Three Modes Idle, desktop | Inspected the menu open. Opened release notes, dismissed with Escape and checked the trigger. | Preserve secondary emphasis. Recheck public version language at launch. |
| Rules, popover and slider · `LobbyRoom`, `Slider` | Lobby Room → Host Waiting and Guest Inspecting Unavailable Colour, desktop | Opened Points to win, focused the slider and pressed Right. Escape returned to the opener. The value stayed at 15 in the callback fixture. Inspected a taken colour. | Verify live value changes, persistence and conflict recovery in a real lobby. |
| Feedback and recovery · `InlineNotice`, `PendingLabel`, `SearchingModal` | Lobby Room → Chat Retry, Search Rescue → Alert Rescue Available, Clarity Guide → Start Here, desktop | Tried delayed failure and retry, Keep waiting, a short notice reversal and waiting on/off. Idle, reconnect and resign were visual checks. | Smooth the open dialog resize and remove the repeated Enable. Check real recovery on reconnect. |
| Optional and required overlays · `GameInfoDialogs`, `ResourceActionStrip` | `/dev/sandbox` → paid-builds and discard, desktop and phone | Opened settings, rules and phone menu. Enter opened a trade and Escape returned focus. Escape after choosing wood kept forced discard open. | Keep required choices explicit. Compare close placement on optional dialogs. |
| Tabs, drawers and replay · `MobileMetaDrawer`, `ReplayPanel`, `GameLogPanel` | Paid builds, Live Finish → Finished Match and Winning Move, Game Feeds → Turn Labels and Copyable Replay, desktop and phone | Switched Log and Chat, closed the drawer, changed the selected event by pointer and keyboard, stepped the replay and checked focus after stats. | Review automatic travel and selection on gold. Repeat with real touch and another player perspective. |

## What to address first

| Priority | Evidence and decision to try | Proof before accepting a change |
| --- | --- | --- |
| Legibility | White player text nearly vanishes on the pale feed. Try a darker text-only variant per colour in `FeedTokenRow`. Keep pieces, avatars and swatches intact. | Inspect every seat colour on the HUD, chat, turn titles, selected row and gold result over different boards. Check that identity survives without colour. |
| Legibility | The white primary label has a calculated contrast of 1.61–2.50 to 1 across the two lime stops. The existing primary ink gives 7.14–11.06 to 1. Trial it on the same face. | Check the small hint, icon, label and busy state on home, forms, lobby and turn control. These are endpoint calculations, not a complete accessibility assessment. |
| Play area | The open feed crosses number tokens at intermediate sizes. Reserve board space or fold the feed when space runs out. | Repeat the measurements below, then pan, zoom, place a piece and reopen chat. Check that the hand and utilities stay reachable. |
| Reduced motion | On 390 × 844 the game log in both live play and replay still travelled about 416px over half a second with reduced motion enabled. | Check `MobileMetaDrawer` on open, switch, dismiss and reopen with both preferences. Skip automatic travel under reduction, preserve direct dragging. Test the separate replay tray too. |
| Action visibility | A ready host can miss Start game. Profile Save is partly below the opening view at 375 × 667. Both can be scrolled into view. | Try Start nearer the seats on short layouts and a visible Save area. Check the software keyboard, zoom and bottom safe area. |

### The two log accents

**Keep gold for the outcome.** The avatar, trophy and turn or reason echo the
standings. When the win has its own replay step, the opaque background covers
the usual current-row wash. Pointer selection becomes hard to see even though
keyboard focus still has a ring. In the long archive the winning city and
the result share a step. The wash remains visible behind the city.
My preferred log trial gives the trophy a small gold background, keeps
the avatar and wording, and lets the usual wash run across the whole selected
row. Keep the full gold row in standings, where there is no competing cursor.
The review also shows a stripe for comparison. The current transcript contract
rules out a left stripe, and the trophy trial solves the issue without one.

**Quiet the phase label.** Placement and Main game are infrequent landmarks.
Raised white glass, shadow and a play triangle together suggest a control.
Try a heavier uppercase caption between rules with the player name intact.
Leave ordinary turns smaller and quieter. Compare the divider alone before
combining changes. The offline review includes browser-only trials.

### Motion in context

| Role | Existing design reference | Observed in this pass |
| --- | --- | --- |
| Point, press, focus | 140ms lift, 90ms press target, 190ms linear fade. Row wash 120ms in and 240ms out. Immediate keyboard ring. | Ranked action lifted 2px then sank to 2px below rest. Tab showed focus and Escape restored the opener. Keep the deep home action distinct. |
| Select | 190ms for the marker. Focus and selection have distinct meanings. | Keyboard selection moved the replay highlight. Resource art switched in place. The winning row needs the check above. |
| Open and close | 220ms, 6px rise from .985 scale, backdrop 140ms. 160ms exit. | Login opacity faded through intermediate frames and was gone by about 167ms on close. Settings appeared without travel under reduction. |
| Reshape | 240ms with content fading as space changes | Email validation grew from 407 to 444px and back. All emoji and Back jumped between 581 and 419px. Keep waiting jumped from 514 to 238px. Try `ResizeRegion` for those two open surfaces, keeping focus and draft values. |
| Wait and recover | Keep width, show progress in place, explain failures beside the action | A delayed email request held 334 × 52px. The lobby chat failure retried into a single row. |
| Arrive and update | 180ms for an ordinary new item or value. Desktop chat uses its 220ms reveal. | Keep history and seeking quiet. Remove private content immediately. Board effects and the decisive move have separate sequencing. The finish fixture covered the result → stats → replay handoff. |

### Words and neighbouring controls

- Prefer **Log in** for the action wherever the current header and ranked
  hint lead. Check About and the legacy **Sign in** path if still offered.
  In that path, switch the heading with **Create account**. Preserve distinct
  account creation and code instructions.
- Use a state such as **Off** beside the **Enable** match alerts button.
  The current offer repeats **Enable**. Preserve paused and blocked states.
- Use **Discard 5 cards** consistently in the drawer, turn indicator and
  accessible name. Keep singular and plural correct in both display modes.
- Compare the left-aligned settings heading and footer Close with the
  centred rules heading and corner close. Align ordinary dismissals if useful.
  A required discard must remain non-dismissible.
- Review the homepage release label and search's beta wording when the
  public version changes. Release messaging has its own approval process.

## Reproduce the size checks

Open [the paid-builds sandbox](http://localhost:3000/dev/sandbox?viewportWall=1&preset=paid-builds&viewerSeat=0)
on the local app. Reload at each size, wait for the board to settle and compare
`[data-board-tile] [data-number-token]` rectangles with `[data-meta-feed-frame]`.
An intersection counts even if the number is partly visible through the pane.

| Surface | Observed |
| --- | --- |
| Paid builds · 1440 × 900 and 1024 × 768 | No intersections among 18 tokens in this fixture. |
| 768 × 1024 | 5 of 18 intersected the feed. Minimising both panels cleared all five. |
| 640 × 600 | 6 of 18 intersected. The top utilities and player area also collided. |
| 844 × 390 | No token intersects the feed, but tokens were about 9px wide against 35px on desktop. Chat touched the hand. |
| 375 × 667, 390 × 844, 430 × 932 | Phone dock present. Tried trade, log/chat, early release and a completed End Turn hold at 390px with a pointer. |
| Lobby Room → Host Ready To Start | Start game began around y=716 at 1440 × 900 and 1280 × 720, and around y=1006 on the two smaller phones. Scrolling restored the action. |
| Live Finish → Finished Match | 1200px showed the replay rail and 1199px the tray. Live 1v1 uses the [compact layout thresholds](MOBILE_1V1_REVIEW.md). Keep the two layout decisions independent. |
| Notation Archive → Terminal · 1440 × 900 | The long fixture took a second check to capture. Once settled, Left and Right moved from event 2541 to 2540 and back. Compared the current and trophy treatments at turn 952. |

Local Chromium, Next development routes, Storybook and the board sandbox.
The code-login option and delayed failure were simulated. No email, real
identity, live queue, multiplayer transport, production verification or
release action. Rectangle tests cover this fixture only. Physical touch,
Safari, keyboard occlusion, safe areas, haptics, sound and sustained play
remain open. The opt-in phone duel study is a separate design.

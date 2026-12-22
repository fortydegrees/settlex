# Responsive 1v1 review

22 December 2026 · Local integration · [Desktop visual reference](V1_VISUAL_REVIEW.md)

## What to check first on an iPhone

1. Pick a settlement, clear it and try a nearby corner. Drag and double tap near
   a circle. Confirm the settlement and road. Rotate with a choice still open.
2. Check the board with Safari’s controls expanded and collapsed. Look at the
   outer ports, the top menu, the bottom command and the notch in landscape.
3. Roll, watch both faces settle and find the dim pair above the hand. Let the
   opponent trade and compare the status with the log. Switch between icons
   and cards before a payout. Check animated cards land at their displayed size.
4. Try the safety switches independently. Open chat, type, hide the keyboard
   and return to the same turn. Check the magnifier, sound, vibration where
   supported, and Reduce Motion on the device.

## What the game screen uses

Seated two-player games choose controls by CSS viewport size for both mouse
and touch. Spectators, 3+ players and archived replays retain their own
controls. The local study can force the compact view.

- Portrait and square windows below 744px use the compact hand and drawers.
  From 744 through 1199px, desktop controls sit below the centred board.
  Below 800px, tighter spacing keeps the build buttons at 48px. Larger
  tablets scale the controls and text together by up to 20% when both
  dimensions allow it. The board keeps its own fit.
  Log and chat start minimized and expand over the board. They remember
  their sizes and same-match visibility separately from docked panels.
  Wider windows use the regular desktop layout.
- Landscape uses the regular desktop layout from 960px, or from 944px
  when at least 700px tall. Its panels start open. Narrower windows keep
  the compact controls.

| Surface | Decision |
| --- | --- |
| Opening | The normal hand stays in place. The build row is hidden. Circles preview a settlement or adjacent road. X clears it. Only the tick commits. |
| Board and timer | Drag, pinch and double tap work independently of selecting a target. Build mode keeps the camera position. The clock stays with the current command. |
| Roll and spend | Both dice settle for 250 ms, pulse and glide into place. Reduced motion goes straight to the result. Paid builds, free roads and robber choices have a preview. |
| Cards and End Turn | Buying and ending are single taps by default. Settings stores each safeguard independently on the browser origin. Playing a card still requires confirmation. |
| Waiting | The most recent public opponent action in this turn stays in the status box. A local decision takes priority. The full log and chat remain in separate tabs. |
| Network and finish | The selected piece stays visible during confirmation. Completion or a change of turn retires the old selection. The disconnect timer fits beside the name. Results, Stats and Exit occupy the vacated command row. |

The authoritative moves still come from the match. `GameScreen.js` selects
the layout. `mobile-duel/mobileDuel.js` computes the board and resting dice
positions and selects the active input position.
`useMobileDuel.js` ties draft choices to a match, seat, position, turn and
pickup. Placement previews and effects use the same board geometry.
No production route depends on the practice opponent or its menu.

## Fitting the hand, feeds and replay

- Below 1280px in the desktop layout, counts sit below the icons at a base size of 24px.
  The full row stays measurable when folded. Three or more different card
  types can collapse into a counted fan if the row pushes the hand too far
  from centre. Two types fold only if the row would clip beside the dice.
  Hover lifts and brightens the fan. Click or tap to open the
  tray, or use ArrowUp or ArrowDown on the fan to focus a card.
- The cards gather into a stack with a down arrow. The build buttons tuck
  away before the glass tray slides up from the hand, just as in Trade.
  Click or tap the stack or outside to close it. Escape returns keyboard focus.
  The buttons return once the tray clears the rim of the hand.
  Between turns the dimmed hand still opens for inspection.
  Trade, Discard, Year of Plenty and Monopoly disable it and hide its count
  until their drawer has closed.
- Resting dice grow with the available portrait space above your hand.
  In landscape they sit left of the active player's box and move past the
  corner port when the gap is too narrow.
- The log and chat can start just below the utility buttons. Trade follows
  the docked panels and the hand as they resize. Floating panels leave the
  drawer its full width. The drawer takes pointer priority during overlap.
- A compact landscape game and a compact two-player replay fit the regular
  hands beside the island. In a seated compact replay the tray owns the
  event summary. On short seated desktop replays the chart starts folded.
  A manual chart toggle persists within the replay. The scrollable area
  fades at each edge with hidden content, leaving the header and footer clear.
- Use the CSS viewport for large tables. At 3840 × 2160, controls and text
  reach 2× the 1920 × 1080 size. The limit is 2.5×. The default log and
  replay column also get more reading room. OS display scaling is already
  reflected in the CSS dimensions.

## Manual review routes

Run these on demand after relevant changes. There is no scheduled audit,
CI task or release check. Start with `pnpm dev` and a touch viewport. For
network checks run the local game service with `pnpm serve` and open a private
two-seat game in separate browser contexts.

| Change | Smallest useful review |
| --- | --- |
| Board, targeting, camera or timers | Start at `/dev/duel-study` or add `#timed`. Try both orientations, clear, reselect, then `/dev/sandbox?viewportWall=1&preset=final-road&viewerSeat=0` for the first roll. |
| Resources and actions | In the sandbox use `paid-builds` with `&resources=icons` and `&resources=cards`. Try each build, cancel and confirm a bank trade. Repeat at 320 × 568 and 390 × 699. |
| Development cards | Use `duel-cards` for Knight, Road Building, Monopoly and Year of Plenty. Buy another card. Switch to `viewerSeat=1` to check hidden information. |
| Crowded hand | Open `/dev/sandbox?viewportWall=1&preset=duel-full-hand&viewerSeat=0&resources=icons` and repeat with `resources=cards`. Check 1023 × 768, 1024 × 768, 1200 × 750 and 1280 × 800. Keep Trade open when resizing the window and widening chat. Give wheat, take wood, then confirm. |
| Portrait tablet | Use the crowded hand at 744 × 1133, 820 × 1180 and 1024 × 1366. Check the gap beside the dice and the outer ports. Open both panels, resize them and type a draft. Minimize one and rotate to landscape and back. Check the draft, panel widths, hand and dice. Repeat with `&count=2` to see the two cards fold and unfold. |
| Forced decisions | Use `discard` and `duel-robber`. Check disabled, complete and submitted choices. The practice route with `#seven` joins these events. |
| Opponent, chat and effects | Use `/dev/duel-study#trade` or `#hand`. Compare the status against the log, open both drawers and rotate. Use two real players to check chat delivery, disconnect and rejoin. |
| Network or game completion | Delay a move by one second, double tap and verify one commit. Finish a private match and open results and stats. With a working archive, reload the finished game and confirm its final replay event. |
| Shared layout | Check the breakpoint on both sides and one large desktop game. Verify the default four-player fixture and an imported replay still use their original controls. |

## Local evidence and limits

- The 22 December pass used the ordinary sandbox and the existing 77-turn import.
  Both browsers cleared all 18 tokens in the sampled replay frames at 17 sizes.
  At 1440 × 900 a widened chat left 90 px beside Trade in both display modes.
  At 1024 × 576 lower port labels can touch the build row. Panning and zooming
  remain available. Physical display performance is unmeasured.

### Earlier checks

- Played both seats of unlisted local games in WebKit and Chromium. Checked
  initial placements, clears, double-tap zoom, rotation, rolls, turn changes,
  chat delivery, settings, disconnect and rejoin, resignation, both outcomes
  and reopening results. A double tap during a 1.35-second delay sent one
  settlement move and retained one preview until acknowledgement.
- Exercised the paid builds, bank exchange, discard, robber, all four playable
  development cards and purchase in the sandbox. Checked preference persistence,
  early hold release and a reduced-motion roll. Sampled the opening, roll,
  feed and menu transitions in the actual match. Input locks and retirement of
  obsolete actions are immediate. Physical touch and device feedback remain open.
- In the resting paid-builds fixture all 18 tokens cleared the visible controls
  and no measured phone buttons ran offscreen at 320 × 568, 375 × 667,
  390 × 699, 390 × 844, 430 × 932, 639 × 820, 667 × 375, 844 × 390 and
  932 × 430 in both engines. At 1440 × 900 there were no token intersections.
- The old feeds covered eight numbers at 640 × 820 and five at 768 × 1024.
  Both now clear the board. The full-hand check covered 20 touch viewports
  per engine in WebKit and Chromium, plus 26 mouse viewports through 4K.
  All 18 numbers and nine ports cleared the resting controls in both resource
  modes. A full hand previously pushed End Turn 58 px offscreen at 1280 × 800.
- In WebKit and Chromium, checked the trade status baseline at 375, 390
  and 430 px and watched the trade drawer open and close. In WebKit, checked
  the projected dice during a roll and after settlement at 1024 and 1440 px.
  Recheck these on physical devices, especially compact landscape readability.
- A selected road survived rotation from 768 × 1024 to 912 × 684 within the
  compact layout. Changing to desktop controls at the earlier 1024 px boundary cleared an
  unconfirmed build without spending resources. The layout changes immediately.
- The local PostgreSQL service was unavailable. The completed game showed the
  replay retry state and reloading its finished URL failed. Used the existing
  77-turn import at `/dev/replay-import/3864045c-0c62-47b4-bfb8-6bdca44754be`
  to check the tray, a midgame jump, stats, return and event 184 of 184.
  A fresh archive and its handoff still need a database-backed check.

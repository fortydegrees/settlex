# Current integration progress

## 2026-12-22 Responsive 1v1

Try the [full hand](/dev/sandbox?viewportWall=1&preset=duel-full-hand&viewerSeat=0&resources=icons)
at 1024 × 768. Open the fan, play a card, then open Trade and widen chat.
Check the leftmost resource in both display modes. The [review notes](MOBILE_1V1_REVIEW.md)
cover phone rotation, replay and large windows.

At 820 × 1180, log and chat start minimized beside the centred island.
Open both, resize, type a draft and rotate. Checked the separate docked
and floating panel settings, opening and closing motion, rapid reversal,
reduced motion, trading and the two-card hand in touch WebKit. In Chrome,
checked panel resizing, board dragging and zoom with both panels open.

At 744 × 1133 the same controls fit with 48px build buttons. At 1024 × 1366
the hand grows from 80px to 96px tall and the dice and text scale with it.
Checked both sizes in Chromium and touch WebKit. Also checked smaller hands,
trade, the tray and reduced motion in touch WebKit.
A physical iPad check remains open.

At 1200 × 750 the development cards now use Trade’s glass and slide.
Checked the build buttons and tray frame by frame on entry and exit,
including a reversal halfway through closing. Reduced motion skips the
movement. Checked tap to open and close in WebKit at 1024 × 768.

Checked local play and an imported replay in Chromium and touch WebKit,
including Trade during resize, keyboard and touch selection, reduced motion
and 4K card and dice landings. All 1,064 focused tests passed. The shortest
windows can still need a small zoom out to clear a port. Physical phone
and high-resolution monitor checks remain open.

## 2026-12-21 Laptop and large display comparison

Added [opt-in desktop 1v1 hand trials](../../app/_features/dev/sandbox/README.md#desktop-1v1-hand-comparison)
for the same starting position at different hand sizes. Compared the existing
layout, a development card fan, and smaller controls with visible stacks.
The Fan trial at 1200 × 750 uses 30px counts below the resource icons in the
same 80px dock. The horizontal layout resumes at 1280px.
Large display scaling is a preview using different logical viewport sizes.
The layout choice is still open. No new match defaults in this comparison.

## 2026-12-21 Mobile 1v1

Integrated the phone duel controls locally. Verified both seats against the
local server and exercised the hand, trades, forced choices and card play in
the sandbox. See the [mobile review](MOBILE_1V1_REVIEW.md) for remaining
device checks and archive coverage. Extended the compact hand to narrow
windows and portrait tablets. Checked the desktop hand with all five
development card stacks in both resource modes.

## 2026-12-21 Last road to first roll

Integrated Ripple into the game after the last opening road settles. The
first roll stays available immediately. Checked `/dev/sandbox?preset=final-road`
in Chrome at 1440 × 900, 375 × 667 and 390 × 844. The cue followed the road
knock by about 460 ms and started within one frame of the lift. Checked the
opponent view, reset, mute, reduced motion, simulated tab hiding, and rolling
before and during the wave. Verified the preview controls down to 320 × 568.
Tests covered the filtered moves for every seat and spectator through full
two-, three- and four-player openings, including automatic road placement.
No networked multiplayer session or production deployment.

## 2026-12-21 Homepage opening and match alerts

Checked `/` in Chrome at 1440 × 900 and 390 × 844. All four settlements
and their roads dropped onto an empty board. At 320 × 568 with reduced
motion, the board opened in its settled position. The account menu stayed
256 px wide on all three screens while alert errors appeared and cleared.
Tested delayed responses, rejection and retry after a lost reply with
simulated subscriptions. Live push delivery remains unverified.

Checked new-player profiles and game history in Storybook, and both
`new` and `populated` on `/dev/leaderboard`.

## 2026-12-21 Opponent purchases

Confirmed builds and development card purchases briefly lift the spent
backs beside the opponent’s hand. The incoming development card stays
face down and takes its place in the stack on landing. The count changes
then. Reduced motion shows the result immediately.

In live 1v1, the back rises over the centre of the board, hovers for
0.3 seconds and flies to the opponent. A second draw waits until the
first has cleared the centre. Larger tables keep the direct flight.
Each 1v1 stack has a fixed column so spending and drawing cannot resize
the panel. A dashed outline and faint emblem mark an empty stack.

In `paid-builds` with viewer seat 1, checked the panel and avatar
bounds through a fourth draw and a first draw using the last three
resources. They stayed fixed at 1440 × 900, 390 × 844 and 320 × 568.
With normal browser caching and 1.05 s simulated latency, the effects
reused both loaded card backs without an extra image request.

Checked `/dev/sandbox?viewportWall=1&preset=dev-card-ready&viewerSeat=1`
at 1440 × 900, 1024 × 768 and phone widths from 320 to 500. Covered two
quick draws, a winning draw, hiding the tab, the first draw in `post-roll`,
all three builds in `paid-builds` and the buyer’s Cards and Icons settings.
Storybook `motion-review-production-pilot--opponent-inventory` checks the
panel, landing slot, empty hand and replay counters in both motion settings.
These were local browser checks with simulated players.

## 2026-12-21 Component library and v1 polish

Checked the shared switch in Audio and replay Show hands at 1440 × 900,
390 × 844 and 375 × 667 in the library and composed stories. A deeper lime
and a blue-grey track make both positions visible. Verified reversal,
keyboard use and instant reduced motion. In a local lobby with delayed
mock responses, pressing Start with an empty seat, an unready guest or a
late change in readiness produced chat activity. A lost connection showed
the banner. The guide shows these outcomes separately.

The [component library](UI_PATTERNS.md) lives at `/dev/ui/library` and
Storybook’s Clarity guide. It uses real components with simulated outcomes.
The follow-up to the desktop review covers login labels, player identity,
profile density, lobby and leaderboard rows, feedback, search, idle and the
game log. The mobile feed fades in place under reduced motion. In the phone
sandbox, measured open and close at 390 × 844 and switched to Chat under
both preferences. Checked reduced replay drag and the profile editor’s
keyboard focus on open, emoji return and Escape. The username label and its
help now have separate accessible roles. The focused suite passed 681 tests.
Provider handoffs, live human matches and physical-device
checks remain separate. The original audit below predates these changes.

## 2026-12-21 Desktop visual review

Storybook `foundations-clarity-guide--start-here` brings together the real
buttons, search, profile, settings and replay feed. Checked at 1440 × 900
and 390 × 844. The [v1 review](V1_VISUAL_REVIEW.md) records comparisons
from `/`, `/about`, `/dev/leaderboard?preset=populated`, Storybook and
`/dev/sandbox?viewportWall=1&preset=paid-builds&viewerSeat=0`, including
intermediate widths and reduced motion. No player-facing change.

## 2026-12-20 Playable phone duel

Use `/dev/duel-study` in development for a local two-seat match. Keep
`/dev/placement-study` for the earlier side-by-side interaction options.
The new preview runs the game reducer, both opening rounds and normal
turns against a small local opponent. Each seat receives its own view.
The menu offers replay and new games, including a timed game, a full hand
and a seeded seven. Replay and chat last for the current page only.

In `/dev/duel-study#hand`, the dice settle for 250 ms, pulse once during
the next half second and glide to the selected corner. At 390 × 699 in
WebKit the glide took about 550 ms, up from 230 ms. Also checked the
opponent roll, fade option and reduced-motion
seven in WebKit and Chrome. The shared roll event and audio timing are unchanged.

The study opts into a phone layout in either orientation. Tapping a legal
site previews the piece. Confirm or clear it in the dock. Playing a
development card and moving the robber get the same second step. Trades
keep their existing tick and have a separate close button. In the study,
buying a development card and ending the turn take one tap by default.
Settings can restore either safeguard independently. The regular mobile
game still uses a one-second hold to end the turn.

The board and its effects now share one layout. To check placement at a
particular viewport, open a fresh local `/dev/duel-study` and use Playwright
CLI `run-code --filename=scripts/design-system/duel-placement.js`. It places
the first settlement and road and checks that neither jumps by more than
one CSS pixel when the animation ends.

Checked touch and rotation in Chrome and WebKit, including zoom and return,
the opening into a normal turn, cancelled and completed holds, paid builds,
trading, development cards, discarding, robber placement, log, local chat
and position replay. At 320px the trade drawer now reserves room for all
five resources. Three seeded reducer matches reached game over. A physical
phone and a complete end-to-end UI match remain unverified. This is an
opt-in prototype, with no release or automatic audit step.

## 2026-12-20 First replay reveal

Checked winning knight plays and victory point purchases from both seats
using local multiplayer moves in Storybook. The music started about half a
second after the award or card landed. The opponent saw a knight flip and
both regular and winning purchases arrive face down. Checked both opposing
views at phone widths, a reduced-motion win and a simulated hidden tab.

Live Finish / Winning City and Opponent Wins show the same final build
from both seats. At 1440×900 in Chrome, Web Audio started 504ms and
505ms after the city settled. The first frame of the winner’s lift followed
within 12ms on both screens. The winner’s confetti still started within
one frame of the chime. The other seat heard the loss sound without paper.

In Storybook, open Live Finish / Winning City and choose Build winning
city. Checked the portrait shine and confetti at 1440×900 and 390×844 in
Chrome. The first canvas draw was within 20ms of the win sound’s final
note at 1.18s, including a separate resignation with the sound request
delayed by 430ms. The 720ms result fade and one-second toolbar fade
begin together. The winner’s confetti now rises higher and falls behind
the card for about one second after it appears. Checked the arc at
1440×900, 390×844 and 375×667. First Dismissal covered reopening and
reduced motion. Spectator Finish showed the shine without the paper.
Archived Results skipped both. Result to Stats and Phone Finish passed.

Live Finish / Winning City plays the final turn from the notation example
with a live city placement. In Chrome at 1440×900 the city landed, then
the winner’s two buildings and six roads lifted and settled over 980ms.
Frame samples showed the dialog, backdrop, toolbar and folded Replay
header beginning together after the wave. No opposing pieces moved.
Checked a resignation and a spectator at 1200×720, the phone tray at
390×844 and reduced motion. Reduced motion skipped the wave and revealed
the result immediately after placement. Seeking and reopening Results
did not replay the win. These are local fixtures.

Checked Storybook Live Finish / Winning Move, Private Room and Spectator
Finish in Chrome at 1440×900 and 1200×720. The toolbar and collapsed
Replay header took one second to reach full opacity. Dismissing
the winner expanded Replay in the usual 240ms. Reversing the panel, reopening
Results, entering via Stats, waiting for the archive and retrying a failed
request all retained the expected controls. Reduced motion was immediate.
Checked the tray at 1199px, 390×844 and 375×667. The imported duel kept
the standard panel timing. These checks used local fixtures.

## 2026-12-19 Replay shortcuts

Checked Play again in Live Finish for ranked, bot and private games using
local navigation targets. The private room button waited for the response.
Closing Results opened the last event, including after a delayed replay
and a failed request followed by Retry replay. Checked the centred Back home
link, hover and press feedback, phone layout and instant reduced motion.

Compared the same finish live and reopened as an archive in Live Finish.
The live card offered Back home. The saved card kept Match stats and the
original lobby action where available. Checked the imported duel at
1440×900 and 390×844, including the full-width stats button. At event 89
the switch to stats kept the board dimmed. Escape restored event 89 and
ArrowRight advanced to 90. Reduced motion switched instantly.

Checked the top Results, Match stats and exit controls on the imported game
below in Chrome from 320 to 1440px wide. At 1200, 1280 and 1440px the row
lined up with the replay panel and cleared the opponent’s hand on turn 44.
Opening stats from the top or the panel footer preserved the event and
returned focus to the shortcut. Arrow keys worked after dismissal. Checked
hover, press, fade in and out, instant reduced motion, the minimised panel
and the 390×844 tray both open and closed.

## 2026-12-18 Results and replay

Checked `/dev/replay-import/3864045c-0c62-47b4-bfb8-6bdca44754be` in
Chrome at 1440×900. All eight victory point images were loaded before the
first click. The first visible frame still varied by about one frame across
first, repeat and post-stats openings. Reduced motion remained instant.

At 1200×720 through 1440×720 the duel panel cleared the revealed opponent
hand by at least 12px on turn 69. Restoring it at 1280×720 showed no
temporary scrollbar. At 320×568 and 390×844 the Match stats shortcut stayed
visible in the tray. Closing stats restored the tray. Choosing a key moment
closed the tray, focused the replay control and preserved arrow-key stepping.

The winner card and backdrop first became visible in the same Chrome frame
on the imported Flansmans game. The first hidden chart images appeared after
the card settled. Reopening Results at turn 44 and closing Match stats kept
the same event. Checked click-away, Escape during entry and during the switch,
arrow keys after dismissal and instant transitions with reduced motion.

Checked desktop and phone layouts down to 320px. Live Finish covered a
delayed archive, replay retry, the original and closed rooms, spectator
controls and paused-alert recovery. Navigation was intercepted before
leaving the fixtures. No queue entry or real room change was made.

## 2026-12-19 1v1 phone preview

`/dev/placement-study` now uses the game’s opponent panel, including its
card stacks and public score. The match-style ellipsis opens the study
controls without changing the space available to the opponent. Use
`#timed` for the standard opening clock, `#light` for a full hand, or the
plain URL for an untimed opening. The hand is a separate scenario.

Checked both hands at 12 phone sizes in Chrome and WebKit touch emulation.
Checked rotation, placing and clearing a road, and dismissing the menu,
chat and log with a selection. Escape no longer also clears that selection.
WebKit could cancel a new tap as the dock finished resizing after rotation.
The camera now ignores small layout shifts within the tap tolerance. The
menu opens and closes instantly with Reduce Motion. This is a local preview
with no match connection.

## 2026-12-18 1v1 opening controls

In `/dev/placement-study`, Light hides the unused build row during the
opening and separates log and chat. The missing pulse on the iPhone was
Reduce Motion. All layouts use the game's subtle circle pulse again and
show static markers with Reduce Motion. Removed the temporary measurement.

Double tap or double click zooms around the contact point and returns to
fit. Targets respond on contact and wait 230 ms after release to distinguish
a single tap, including in Instant. Road choices use the same pulsing
circles as settlements, with a faint road beneath each. The raised cancel
button sits beside the placement action in both orientations. Kept the two
local counts on their own layers to prevent a one-frame inventory flicker
in Chrome.

Checked all four methods in Chrome and WebKit touch emulation at 390×699
and 844×390, including zoom with a pending selection, reversal and reduced
motion. Also checked pinch, pan, the full hand, chat and log, the timer and
smaller layouts down to 320×568 and 568×260. The new gestures still need
a physical phone check. Changes are confined to the local study.

## 2026-12-17 1v1 opening placement study

`/dev/placement-study` compares Dock, Nearby, Pair and Instant on the same
empty board. It uses the game's legal opening sites and roads. Pair keeps
both choices editable under one settlement timer. The study ends after one
settlement and road and sends no match moves.

Checked selection, reversal, the Nearby tick, piece landings and reduced
motion in Chrome and WebKit. The standalone preview covered 320×568 through
430×932 in portrait, 568×260 through 932×430 in phone landscape, and larger
windows up to 1440×900. Tested rotation mid-choice, pinch, pan, zoom, expiry
and restart in touch emulation. Physical iPhone testing remains open.

The second pass keeps the resource hand and build supply on screen, with
the current action in the turn slot. The method menu also switches between
Icons and Cards. Verified the game's corner pulse with and without reduced
motion, menu and confirmation transitions, one-finger panning at the initial
zoom, and selecting and recentering after dragging at 390×699, 390×844 and
844×390. Safari's own toolbar tint needs a device check.

The third pass compares two positions for the game log and chat. It uses
the match drawer with local messages and logs only confirmed pieces.
The timer sits beside the action. Checked the stronger corner pulse and
translucent road choices in Chrome and WebKit, including reduced motion.
The drawer opens and closes without losing a selection through rotation.
The phone preview remains separate from live games.

The fourth pass restores the board's original pulse. Compare Original,
Light and Grouped on the same selection. The Full hand scene starts a
single post-roll road on the same island. Inspect the dev stack in place
of the build tools. The normal game rules charge the local hand once on
confirmation. Checked the tray in both directions, cancellation, the
timer and card counts with Chrome and WebKit touch emulation, including
375×667, 390×699, 390×844, 430×932, 568×260 and 844×390.

## 2026-12-17 Playing development cards

Played Knight, Road Building, Year of Plenty and Monopoly in the Chrome
sandbox on desktop and at phone sizes. Checked fast opponent reveals with
simulated effects, a choice already open on load, two identical picks,
four Wood from three players, an empty Monopoly and reduced motion.
Rechecked the first and duplicate development card purchase destinations
after changing how the neighbouring cards move.

## 2026-12-17 Development card purchases and build costs

Played through the Build and draw sandbox preset in Chrome. Checked paid
placements, cancellation, free starting placement and the last three cards
leaving an empty hand. Checked Cards and Icons, the first and duplicate
development card landings, reduced motion, and the phone layout at 390×844.
An immediate double-click with the reveal module delayed spent one cost.
The next purchase worked after landing. Ending the turn mid-reveal let
the card finish its flight and the log show the result.

The server integration test checked four consecutive purchases in one
turn. The first three added ten seconds each and the fourth added none.

## 2026-12-17 Hand drawers and development card motion

In the game sandbox, checked Trade, Discard, Year of Plenty and Monopoly
in both resource modes at ten viewport sizes from 320×640 to 1440×900.
All 80 combinations stayed on the hand with clear controls. At 320px the
two pickers kept five 44px targets. Completed a four-Sheep trade in Chrome
and Playwright WebKit and selected and returned a discard in Chrome.

Checked hover, return and clicking the bottom of the original button.
Compared the first play frame with the pressed face on desktop and in
the phone tray. Checked keyboard play in Icons mode, the Knight purchase
landing and a stationary reduced-motion reveal. The desktop and phone
development card stories now exercise the interactions in Storybook.

## 2026-12-17 Development card sharpness

Reproduced the blurred Year of Plenty artwork in macOS WebKit at 2× on
`/dev/sandbox?viewportWall=1&preset=dev-card-ready&resources=cards&viewerSeat=0`
at 1440×900. Compared the corrected card at the same magnification and
reviewed all 134 tracked SVGs, including the 12 card faces and backs.
Compared the three affected symbols in `public/svgs/plus/` before and
after clipping their shading to vector outlines.
In Chrome and Playwright WebKit, sampled hover in, out and reversal,
checked the stationary reduced-motion state and opened and closed the tray
at 320×640, 390×844 and 430×932.

## 2026-12-17 Desktop hand and dock

Checked seat 0 in Chrome on `/dev/sandbox?viewportWall=1&resources=cards`.
At 1440×900, 1366×768, 1280×800 and 1024×768 the `dev-card-ready` hand
cleared the dice. The buttons overlapped the bar by 8px with 4px clear
above the cards. Sampled the purchase flight into an empty bay and a
Knight stack. The final face matched its reserved slot and the third
Knight's count appeared on landing. Checked hover in both directions,
quick trade, discard and return, Year of Plenty, reduced motion and
switching to Icons and back. At 320×640, 390×844 and 430×932 the
`sparse-hand` phone preset kept four readable Sheep and one Wheat.

With Icons selected, checked the same 46px development cards at widths
from 1000px to 1440px, including all three groups at 1024px. A purchased
Knight landed in its reserved slot. In `sparse-hand`, checked the 3px
group lift and return, rapid pointer reversal and a stationary highlight
with reduced motion. Click, Enter and emulated touch opened a four-Sheep
trade in both modes. Hovering the single Wheat brightened it in place
and kept the arrow cursor. In `dev-card-ready` the highlight followed
one copy at a time. In `year-of-plenty` the hand stayed still. Discard
still lifted only the chosen copy.

## 2026-12-17 Empty resource hand

Checked seat 0 on `/dev/sandbox?viewportWall=1&resources=cards` in Chrome
at 1440×900, 390×844 and 320×640. In `production-eight-current`, both
Sheep stayed visible through landing as the dashed outline faded away.
In `dev-card-ready`, buying the second card spent the last resources.
The three faces faded in place and the hex stayed centred beside the
development cards. Sampled both directions across frames and checked the
instant change with reduced motion. Switched between Cards and Icons
both ways during a roll and checked that the flights cleared.

## 2026-12-16 Live avatar reactions

Hover your avatar or focus it and press ArrowUp. Click for your profile.
On touch, tap once to choose a reaction and again for the profile menu.
The ten options appear in two rows above your avatar. A new reaction
replaces the last one for 3.5 seconds. An opponent's bubble sits below
their visible portrait and lets board clicks through.

Checked the shared picker on `/dev/reactions` at 1440×900 in the in-app
browser. Sampled opening, closing and bubble arrival, checked Escape and
focus return, profile access, mute and unmute. The shared Next server
stopped responding, so the WebKit touch checks mounted the same sandbox
and game components in a temporary local page with the compiled game CSS.
Checked 375×667, 390×844 and 430×932, including 44px targets, two taps,
outside dismissal and instant reduced motion. On the 390px layout,
checked discard, robber, settlement and road placement, and selected
an emoji with Enter while a wood-for-ore trade stayed ready. Held the
echo to verify immediate dismissal, then released it and sampled expiry.
Physical phone testing remains open.

Real socket tests cover two seats and a spectator, sender credentials,
payload validation, separate burst limits and ordinary typed emoji.

## 2026-12-16 Resource display

In Chrome, checked seat 0 on `/dev/sandbox?viewportWall=1&preset=sparse-hand&resources=cards`.
Four Sheep and one Wheat fit separately in a centred row at 1440×900
and 390×844. At 320×640 all four Sheep were countable without a badge.
Measured the same top edge and height for every card at all three sizes.
In `discard`, hovering the middle Wood lifted only that copy. Picking it
sent it into the drawer while the two neighbouring cards slid together.
Checked the straight row again after putting the card back, including
number-key picks, Backspace and instant reduced motion in the sandbox.
Checked `post-roll` at 1440×900, 1024×768, 768×1024, 430×932, 390×844,
375×667 and 320×640. The cards cleared the dock buttons at every width.
All five discard controls were at least 44px wide on the 320px phone.
Cards and Icons remain separate user choices at every width.

Checked the `trade-ready`, `production-eight-current`, `year-of-plenty`,
`monopoly` and `robber-move` effects. At 390×844, sampled the `discard`
flight and return, used the number keys and Backspace, confirmed with
reduced motion and switched modes from the match menu. The drawer owns
the departing face immediately. Reduced motion skips the slide and flight.
Two Sheep from a roll and two from Year of Plenty each landed at the
positions reserved for their individual copies.

Rechecked both display modes in the sandbox at 1440×900 and 390×844.
Observed the artwork during production, trade, discard and undo, Year of
Plenty, Monopoly and steals, then checked the hand and desktop and phone
logs. Switching either way during a roll changed the moving resources and
updated existing log rows without duplicating the payout. The tile's own
symbol faded out during production and returned afterwards. With reduced
motion, production faded in place and drawer selections settled immediately.
The thief saw the same resource in flight and in the log. Seat 3 saw a
back on a simulated steal between two other seats in both modes.

In a saved duel on `/dev/replay-import`, stepped to an earlier turn, toggled
Show hands and checked the read-only resources at 1440×900, 1152×768 and
390×844. The opponent returned to card backs when hidden. No live game
or physical phone was involved.

## 2026-12-16 Avatar reaction design study

The development-only `/dev/reactions` defaults to Above with two rows of
five. The picker and your reaction appear above your portrait. Opponent
shows a temporary example centred below their portrait, even over a port.
Side and Hybrid remain available for comparison. All three sets keep
thumbs up and down together on the bottom row. Choosing 12 adds thinking
and melting faces and arranges the emojis in three rows of four.
Neither seat sends messages.

Checked the duel at 1440×900, 1280×720 and 1024×768 and the four-player
table at 1440×900 in the in-app browser. Sampled both drawers opening
and closing, hover, selection, bubble arrival and expiry. Checked Escape,
profile click, local port clearance and instant reduced-motion feedback. Above
can temporarily cover the corner of chat. Checked 375×667 and 390×844
with pointer input. Physical touch remains untested.

## 2026-12-16 Feed rendering and placement previews

Checked `/dev/sandbox?preset=post-roll` and `?preset=robber-move` at
1440×900 in Chrome and WebKit. Sampled pickup, movement, lock, release,
placement and the victim choice with normal and reduced motion. Also
checked zoom before and during pickup in Chrome. A stationary road or
robber stopped scheduling spring frames and still completed placement.

The Feed Availability story Mobile Feed History checks lazy opening,
draft retention, scroll position and drawer cleanup at 390×844 and 375×667.
Compared the desktop log and wrapped chat fades at seven scroll positions
in both engines. Rechecked the recorded duel in Chrome with both hands
settings and both player perspectives, including a seek after switching.
Offscreen arrivals kept the reader's position or followed the tail as
appropriate. The existing drawer slide still runs under reduced motion.

## 2026-12-16 Replay header and chat availability

Checked an imported duel in Chromium. At 1440×900 the opening animation
produced 12 frames with a temporary scrollbar before the change and none
afterwards. At 1280×548 the controls still scrolled under a fixed header.
Clicking either end of the header folded and restored the panel. Opening
Match stats with the panel folded and closing it returned focus to the
shortcut and kept turn 44. At 390×844 the open tray kept its position
through the same trip. At 320×667 the closed tray stayed closed.

In WebKit the full import stalled, so the browser used the first 18
actions of the notation example. No temporary scrollbar appeared in
either direction. The header closed the tray at 390×844 and measured
44px high. With reduced motion, the panel and turn label switched
immediately. These phone sizes were emulated.

Checked the dimmed Chat button with a click, Enter and Space. The hover
hint read “No chat recorded”. The phone log opened with Chat disabled.
With a turn 12 message supplied to the browser, chat opened at setup,
announced the first turn with chat and showed the message after a jump.
Reloading the empty recording kept chat disabled even with the same
match’s open preference. The recording on disk was unchanged.

## 2026-12-16 Folded replay log and score previews

Reproduced the disappearing log button in the imported duel. In Chromium
and WebKit, reloaded with the log folded, stepped forward, jumped to turn
52 and clicked the centre of the tile. Repeated after folding and jumping
back to turn 13. The button stayed in place and the log opened on the move.
In WebKit, the Folded Game Log and Desktop Feed Interactions stories passed,
including the chat width check when the scrollbar appears.

The compact chart shows an event icon only while previewing a turn button.
In Chromium, checked all seven buttons against the imported duel. Hover and
keyboard focus left the cursor on the current move until activation. Sampled
the preview entering and leaving, including reduced motion. Checked direct
chart seeking and switching between keyboard and pointer input. With the
browser resized to 320px and 390px, the tray opened with a clear plot and
all seven buttons. Selecting a turn jumped to the move and closed the tray.

## 2026-12-16 Results to Match stats

Checked the imported duel on `/dev/replay-import` in Chromium and WebKit.
Sampled the 1440×900 transition frame by frame. The panels keep their
horizontal positions as Results gives way to stats. Dismissal fades back
to the same event. Checked interrupted opening, reduced motion, click away,
Escape, focus, arrow keys, saved games, a card draw and a key moment.
The Live Finish ResultToStats story checks both the handoff and the first
arrow step after dismissal. It passed with normal and reduced motion.
Also checked delayed and failed archives, Next game and the phone finish.

Checked the replay tray and its stats shortcut at 320, 375, 390 and 430px
in WebKit. The opaque phone tray keeps the board out of the chart.
Checked the game-over preset in the sandbox viewport wall separately.
Dice details worked with hover, keyboard focus and emulated touch in
Chromium. The compact graph keeps labelled jumps, while the full stats
charts keep their turn scales.

## 2026-12-15 postgame and replay

Checked a local 828-frame duel on `/dev/replay-import` and the Live Finish,
Notation Archive and Match Stats stories in Chromium at widths from 320 to
1440. The log, chart and jumps agree on turns 52 and 69. Returning from stats
retained the cursor, perspective, hand visibility and tray state. Reopening
stats restored its scroll. Repeated clicks on Next stayed at the same height
through events 557–559 of the three-player archive.

Watched the result close and return, the phone tray, the delayed archive and
the private room pending and error states. Dialog opacity changed in both
directions with normal motion and switched immediately with reduced motion.
Step and scrub updates stay immediate. Checked repeated archive failure then
retry and inspected a revealed hand with multiple development card types.
The lobby response and bot availability were simulated. Captured each exit
destination before navigation without starting games or joining a queue.

The duel now has 185 playback positions with all 299 non-divider log lines
linked. Frames 293 and 306 are consecutive steps. Checked all 17 purchases
and seven key moments against their recorded turns. Verified the card
timeline down to 320px. Selected both turn-45 Knights by mouse and keyboard
and tapped the two different turn-67 draws using touch emulation. Checked
the fan lift and return, fixed hit areas, reduced motion and scroll restoration
on returning to the chart.
Held arrows on the duel and a 2,542-position notation archive stopped
without trailing steps. Repeated inputs may coalesce between paints.
Large seeks move the log immediately. Perspective changes keep manual
scroll position. Results keeps the desktop panel and phone tray mounted.
Checked turn-based chat forward and backward in Storybook and verified
setup, timed and untimed messages through a PostgreSQL archive round trip.

## 2026-12-15 sound, placement and desktop feed regression checks

On the live build's source, WebKit showed a blank frame between the moving
road and the static road. Suspending Web Audio after the first unlocked
placement also reproduced silent moves with a stationary audio clock.
The cause of the original Safari session's silence remains unconfirmed.

Checked WebKit and Chrome at 1440×900 on `/dev/sandbox` with
`settlement-placement` and `post-roll`. Sampled consecutive frames through a
quick settlement and road, then a city upgrade with normal and reduced
motion. Each piece remained visible at the same coordinates during the
swap. Checked the opening cue with a simulated start marker, mute, unmute,
audio recovery and output at the master gain. Replayed all three pieces
in `/dev/effects` and checked cleanup.

Old folded preferences and a different match restored the saved sizes with
both feeds open. Reloading the same match restored the folds. Sampled both
directions, mid-fold reversal and immediate reduced-motion changes. Checked
the phone layout at 390×844 and 320×568. These were local checks.

## 2026-12-15 resign confirmation

In Storybook’s four-player Desktop Match Feed at 1440×900, measured from
mouse release to the first clearly visible confirmation in the in-app
browser. Across three fresh loads each, the lazy dialog took 321–334 ms.
Loading the prompt with the game screen made the fade visible in 78–106 ms.
Checked the flag tooltip, Cancel focus, Escape, focus return, preserved chat
draft and reduced motion. Checked the labelled menu action and dismissal at
390×844 and 375×667.

## 2026-12-15 desktop game log and chat

Checked `/dev/sandbox?preset=production-eight-current` at 1440×900, 1024×768
and 390×844. In Storybook, `Composed Surfaces/Gameplay/Feed Availability`
includes a four-player Desktop Match Feed with local messages and 20 turns.
Checked the centred return arrow, chat notification, draft, independent
minimise controls, divider and bottom edge. Collapsing a tall log kept the
chat height. Resizing kept a live log at the newest turn and preserved the
scroll position when reading history. Mobile drawer and replay checks passed.

Checked the shared width at 1024×768 through 1920×1080. A 367px preference
survived reload, fit to 357px on the smaller table and returned to 367px
on a wider one. Checked the 300px minimum where space allows, double-click
reset and divider reversal. Sampled both panels opening and closing, including
the composer position, a mid-fold reversal and reduced motion. Drag updates
follow the pointer directly and save only on release.

## 2026-12-15 chat

The Blocked Chat story under Game Feeds simulates a false positive.
Measured the notice opening in 240 ms and closing in 160 ms after five
seconds on desktop and phone. The input stayed still. Checked Edit, fresh
typing, expiry while chat is hidden and reduced motion.

In Chrome at 1440×900 and 390×844, a block cleared the input, Edit restored
the full draft and fresh typing dismissed the private notice. Checked masked
sends, avatar and chat menus, opening a profile link in a separate tab and
unmuting from the player box after reload. Storybook covers Player Chat
under Feed Availability, Seated Chat and Spectator Chat under Lobby Room,
and the neutral live/replay views. The host can still remove a muted spectator.

Checked the opponent menu in `/dev/sandbox?viewportWall=1&preset=pre-roll`
at 375×667, 390×844, 430×932 and 1440×900. On phone also checked waiting,
post-roll, settlement and road placement, discard, robber, dev card, trade
and game over, including board pan and the end-turn hold.

## 2026-12-15 portrait and action clocks

In Chrome on `/dev/sandbox?preset=trade-ready` at 390×844 the old portrait
kept the previous deadline for ten frames after End Turn. After the fix,
the clocks matched on all 779 sampled frames across that handoff and
`/dev/sandbox?preset=robber-move&viewerSeat=1` at 390×844, 1440×900 and
320×568. The portrait still animates in.

In Storybook, checked timed and untimed turns at 320×568 with reduced
motion, 390×844 and 430×932. With the timer set to Off, Roll Dice, End
Turn and waiting prompts fill the space beside the feed buttons. Timed
games keep the clock slot while connecting. Rechecked the single discard
countdown and the read-only replay row.

## 2026-12-15 discard prompts

In Chrome on `/dev/sandbox?preset=discard&viewerSeat=0`, a selection
survived resizing from 390×844 to 1280×800 and back. After confirming,
the action box showed “Visitor 2 discarding” with one countdown and no
portrait bubble. Checked 1440×900 and reduced motion at 320×568.

In Storybook, checked Responsive Discard and Resource Action Strip,
including the disconnect warning. Simulated spectator and replay views
at 1440×900, 1024×768, 390×844 and 320×568. Spectators saw “Players
discarding” change to one name and then clear. Compact replays showed
the message beside the menu, clear of the playback controls.

## 2026-12-15 settlement to city

The approved sound pairs a 145 ms reversed settlement with the existing
city knock. In Chrome at 1440×900 the loaded clips started 333 ms apart
in both the sandbox and the observer preview in `/dev/effects`. Reduced
motion played only the knock. Ordinary settlements kept their own sound.

Rechecked the two-stage upgrade on `/dev/sandbox?preset=post-roll`.
The settlement rises and changes into a city in mid-air. Contact moved
from 220 to 340 ms for the builder and 320 to 400 ms for observers.
Chrome decoded about 40 ms of silence at the start of the city sound.
Checked the playback offset and landing against 60 fps captures at
1440×900, a tap at 390×844, a stationary fade at 320×568 with reduced
motion, and no second knock on returning to the tab.

In Chrome at 1440×900, `/dev/sandbox?preset=post-roll` covered the City
button, direct upgrade, and a simulated opponent's view. Compared the
rise, landing and handoff to the static city frame by frame. A simulated
480 ms delay kept the preview or original house visible. A dropped move
restored the house and targets after three seconds. Hiding the tab mid-rise
left one city on return. Checked 390×844 and reduced motion at 320×568.
On `settlement-placement` the first road could still be placed during
the settlement drop.

## 2026-12-15 pending robber and counter timing

In Chrome at 1440×900, `/dev/sandbox?preset=robber-move&viewerSeat=1`
showed the pending robber without placement targets. Checked the handoff
to a confirmed move and steal, the mover's cursor and victim picker, and
the 390×844 and reduced-motion 320×568 views. Simulated hiding the tab
mid-flight and checked that one static robber remained.

On `production-eight-current`, the sandbox clock's second render flushed
the effects queue. With and without that update, the sheep total now changed
within one frame of the last card landing. Ending the turn during flight
kept the payout in sync. Checked the opposing stack and the longer fade
back to the wheat tile's normal shade.

Compared the same blocked 8 with and without the symbol at 1440×900.
Removing it kept the wheat visible and preserved the brace and fade.
Checked 390×844 and the fade alone with reduced motion at 320×568.

## 2026-12-15 resource payout and blocked tile

In Chrome, `/dev/sandbox?preset=production-eight-current` showed two sheep
cards spreading above the 8 and landing on the sheep icon. The wheat block
appeared about 300 ms after landing. Checked 1440×900, 390×844 and 320×568.
With reduced motion at 390×844, the cards faded in place and the block
appeared without moving the robber.

## 2026-12-15 resource and victory point counters

In Chrome at 1440×900, `/dev/sandbox` covered a two-card payout on
`production-eight-current`, a city upgrade and a private VP card. Stepping
through `/dev/analysis?analysis=0` showed the opponent's public score rising
and falling with hands hidden and revealed. Checked phone layouts at
320×568, 375×667, 390×844 and 430×932. The narrow badge cleared Trade,
reversing a four-wood trade selection restored the count, and reduced
motion showed the new resource and VP totals without animation.

## 2026-12-13 fresh match opening

Chrome followed a host and guest from `/lobby/[lobbyID]` into the same
`/g/[matchID]` without a document reload. The 1280×826 and 1440×900
desktop checks and 390×844 phone check covered the avatar positions,
colour changes, delayed entry and the opening cue. At 320×568 the
settlements entered from the edge after scrolling past the seats.
Reduced motion, spectating and reopening the room skipped the flight.
A simulated 503 on entry surfaced the error. Play vs Bot showed
“Game starting” at 390×844.

Local Chrome checks paired two claimed accounts in a real ranked duel at
desktop and phone widths. Both saw the same match open from the homepage.
Play vs Bot covered a delayed route, muted audio, a 320×568 reduced-motion
viewport and a reload. A settlement placed during the reveal advanced to
road placement on the same click. The recording captured the start cue
alongside the centre tile, both rings, ports and number tokens.

## 2026-12-12 main pages

Chrome covered the 404, sign-in, profile edits, lobby navigation, removal
and confirmation states at desktop and phone widths, including the emoji
grid at 320×568. Touch WebKit covered the board tokens, removal banner and
Fluent avatar selection. Delayed and intercepted API responses exercised
public and private creation retries with the same request ID, lost leave
and rejoin replies, a full lobby and a username conflict. Keyboard, pointer
and reduced-motion checks covered confirmation focus and dismissal.

## 2026-12-12 signup profile

Chrome and WebKit covered guest signup, fresh signup on `/account`, the
emoji picker, a taken username, persistence after reload and returning
sign-in. The profile step fit at widths from 320 to 1440 px. With the
queue endpoint stubbed, a delayed save sent one ranked request after
success. A simulated provider return covered both Save and play and
dismissal. Local Google and Discord sign-ins were unavailable.

## 2026-12-12 audio loading

Chrome at 1280×720 fetched 52,197 bytes of MP3s on `/` and 504,946 bytes
at `/dev/sandbox?preset=pre-roll`, down from 181,521 and 913,114 bytes.
Revisiting the board used the disk cache for all 29 files with no transfer.
Muted visits to `/` and the `dev-card-ready` preset made no sound requests.

At 1440×1080, Chrome played both award takeover sounds while ordinary
preloads were held back. Unmuting restored Knight playback. After a muted
reload, keyboard-only unmute and replay played both the road takeover and
Knight cues. Resigning in the local sandbox loaded the loss cue alone.
At 1440×900, WebKit played
press and release samples on the homepage and the sandbox End turn button.

## 2026-12-12 development card audio

Played Knight, Road Building and Year of Plenty from the local hand and
through the opponent replays at `/dev/sandbox?preset=dev-card-ready` in the
1280×720 in-app browser. Checked the short local swish, the longer opponent
flip and the unchanged Monopoly cue. Reset cleared the card between plays.
The three decoded MP3s matched the approved takes at the game's volume settings.

## 2026-12-11 numbered guest header

Checked the shared header on `/` in Chrome and WebKit at 320×568, 360×704,
375×780, 390×844, 768×760 and 1440×900. A fresh visitor opened a friend
lobby at `/lobby/[id]` and kept the same number through a reload, profile,
game history and dismissed ranked prompt. Email signup kept the profile
and redirected its old numbered URL to the new name. Chrome also covered
the optional alerts bell and long legacy guest names on narrow screens.
Two fresh guests joined a private lobby and started a game in Chrome.
Both used the guest face on the live board at 1440×900 and 390×844 with
distinct seat colours. WebKit preserved the face through email signup.

## 2026-12-11 gameplay audio

In the 1280×720 in-app browser, `/dev/effects` played an ordinary payout.
At `/dev/sandbox?preset=production-eight-current`, the two cards landed
before the robber flash and sound. Reset during the gap cancelled the cue.
The `discard` preset played a tapering five-card sequence. At `dev-card-ready`,
local Monopoly had a clear swish before the piano, and the opponent retained
the longer flip timing.
## 2026-12-09 live turn clock

On local live matches at `/g/:matchID`, the desktop turn clock reached
`0:00` before an automatic end turn and before the automatic robber placement
after a Knight. Clock regressions cover a three-second presentation delay,
deadline extension, the separate robber stage, and resuming the turn clock.

## 2026-12-04 public duel rating review

`/leaderboard` shows the fresh database's empty board. Development fixtures at
`/dev/leaderboard?preset=populated`, `sparse` and `guest` exercise pinned and
inline ranks, movement, provisional progress and guest claims. Chrome checks
covered 1440×900 desktop and 320–390 px phones. The public profile and
postgame result stories cover the chart, both signs and first-game progress.
## 2026-12-04 player-coloured ports

Travel is the default when a settlement claims a port. The player's colour
travels along the occupied landing strip over 360 ms. When it reaches the
port, the face and rim take on the player's colour and the marker and rate
badge grow 6% and settle back over 280 ms. A city keeps its settlement's tint.

A manual settlement placement at the brick port confirmed the timing. Opening
the port ownership preset showed six ports already tinted, and reduced motion
showed the final colours immediately on placement. Use **Replay port claim**
at `/dev/sandbox?preset=port-claim&viewportWall=1` to repeat the placement.

## 2026-12-04 shared board camera

The locally approved glide and shoreline rebound now run in `GameScreen` for
matches and replays. The sandbox follows that default and accepts `momentum=0`
for the original pan. In an unlisted match on the local game server, a 1× flick
went from 174 px at release to 311 px at the wall and settled back at 195 px
in macOS WebKit (1100×760). The same flick stopped at 174 px before promotion.
On the default camera the two-card sandbox payout interrupted a moving board,
completed with zero camera drift, and allowed the next flick to coast.

## 2026-12-04 board momentum sandbox

At `/dev/sandbox?preset=production-eight-current&momentum=1` a flick at 1×
glides and rebounds at the shoreline. Grab or pause before release to stop.
In macOS WebKit at 1440×900 and 390×844 the moving camera stopped on the first
payout frame. Both cards appeared on the paying tile and completed with zero
camera drift. In these local runs median frame time was 17 ms in both versions.
The 95th percentile was 18 ms with the regular camera and 19–20 ms with momentum.
The robber moved with the board and the Largest Army award held its screen
anchor. Chromium touch emulation at 375×667 and 430×932 exercised single-finger
release, immediate catch, pinch and reduced motion. Physical Safari input
remains a feel check for the preview.

## 2026-12-03 resource production timing audition

On the 1440×900 sandbox board, `?preset=production-eight-current` and
`?preset=production-eight` use the same 3 + 5 roll, city payout, and blocked
settlement. In Chrome the current sweeps began about 1 s before the first card
appeared. In the preview the paying token brightened on the first pop, and the
blocked token darkened about 300 ms after the last card landed. The existing HUD
count transition began about half a second before the last card landed in both
runs. Reset roll restores the fixture. The preview is local to its sandbox preset.

## 2026-10-31: background gameplay and resume

Added behavioral coverage with the installed bgio-effects emitter and real GSAP:
held pre-roll state advances to discard without an animation frame; a 30-second
resume does not replay the roll; only owned animations/deferred work finish;
normal foreground timing and silent resume cleanup remain distinct. The revised
audio tests cover hidden gameplay cues, overrides, mute and unlock.

The game UI plus homepage-demo suite passed 501 tests in 98 files; the additional
silent-resume case brings the focused presentation suite to seven passing tests.
Focused lint and whitespace checks passed. In the in-app sandbox with controlled
visibility, hidden rolls updated dice/resources/controls; deferred and active
robber movement restored the static robber; hidden Knight play/resolve and local
card purchase cleaned up before returning. No console errors in those flows.
These checks do not qualify physical Safari suspension, real network interruption
or mobile OS sleep. Homepage playback and feed autoscroll sources were preserved.
Local only; no push or deployment.

## 2026-10-31: accepted discard dismisses idle warning

Fixed server idle tracking ignoring a human's manual discard during another
player's turn. The accepted move clears that player's idle strikes/deadline and
cancels the pending forfeit; the published snapshot removes the client prompt.
Red/green coverage includes the real game reducer, server pubsub and client
presence reader, rejected and automatic discards, and independent roller activity.
32 focused tests passed; `pnpm test:server` passed 654 tests (18 skipped), focused
lint and diff whitespace checks passed. Scrollbar history/styles were inspected
only; no scrollbar changes, push or deployment.

## 2026-10-31: resign dialog layering and button feedback

Reproduced the robber preview over the resign dialog in `/dev/sandbox` at
1440x900. Verified the corrected preview at 61 and real roll distribution
(three animated cards) at 60 beneath the dialog at 80. Danger hover lift/wash,
pressed depth, keyboard outline and reduced-motion suppression were observed.
Desktop Resign and audio utility have matching computed material/shadow.
The phone menu-to-resign flow fits at 390x844 without horizontal overflow.
Building previews use the same layer token; their active placement state was
not visually qualified in this pass. UI policy, focused lint and all 34
UI-policy/display-font tests passed. The local server also logged unavailable
database/auth API requests (including a match-alert error-response RangeError);
these flows were not qualified by the sandbox checks. Local changes only;
no push/deployment.

2026-10-26: curated maintained product motion/feed/replay changes into the cleaned
feature owners, retaining source commit attribution. Shared UI stays in app/ui;
game text and replay/runtime models retain independent library ownership.

Generic replay-import and staged decision-review tools live under /dev with
development/loopback/same-origin API guards and external inputs/adapters. Legacy
URLs redirect only in development. Canonical environment settings use absent-only
legacy fallback; saved response formats/keys remain compatible.

Focused behavioral checks and UI policy are recorded in the task receipt.
Integrated browser/motion/reduced-motion checks and broad verification are pending
at this checkpoint. This is a local candidate; no publication or deployment.

OpponentInventory pilot now verifies the intrinsic hidden-stack resize owner and
the bounded revealed replay viewport separately. Parent rendered checks passed
at desktop1440x900 in normal and reduced motion; production geometry is unchanged.

2026-10-26: corrected revealed replay hands so all five resource counters fit on
desktop and tablet. Replay now uses the existing compact HUD and bottom tray
below 1024px, matching the desktop side lane's breakpoint and preventing the
panel from covering the opponent hand. Rendered checks cover 750px, the
1023/1024px boundary, 1056px and 1440px. The 390px phone hand retains horizontal
scrolling, including keyboard access without seeking the replay; masking still
removes revealed identities immediately. These changes are local verification,
not publication or deployment.

2026-10-26: compact replay opponent rows now take their content width, capped
by the available space, so a single opponent centres instead of anchoring left.
Verified the real replay at 750px, 375px, 390px, 430px and 1056px, including phone
hand scrolling. This is a layout correction, not full integration qualification.


2026-10-27: repaired revealed opponent resource rails in the everyday checkout.
All five counters now use the local cockpit's shared stacked resource component,
with larger desktop artwork/type when the HUD has room. Revealed bars use actual
responsive layout instead of scaling a fixed-width scrolling hand. Extra known or
unavailable cards stay in a separate bounded keyboard-scrollable bay; they do not
push resource counters out of view. Hidden hands retain card-back stacks.
Rendered checks: real imported replay at 375×667, 390×844, 430×932, 750×959,
1056×1408 and 1440×900; empty/full resources, known development card, reveal off/on.
Storybook RevealedOpponentResources passed at phone and desktop viewport widths
(double-digit counts and unknown resources/cards); OpponentInventory passed;
DenseResources and WaitingReadOnly passed at their intended phone viewport.
UI policy and focused lint passed. Local change only; no push/deployment.

## 27 October — full replay transcript and consolidation audit

Restored the full recorded transcript independently of the selected board frame;
kept perspective masking, active event keys and incomplete-record result gating.
Tests now protect the desired full-log contract rather than the integrated prefix
implementation. Red/green: three failing cases then nine passing props tests;
19 focused props/notation/log-row tests pass, and the complete app runner passes.
Rendered desktop and 390x844 phone: future-row seeking and rewind work; desktop
rewind to Event 3 retains 247 rows including final win, and current settlement row
is highlighted. Board perspective with reveal off hides stolen resource identity.
Known separate existing issue: final win may map to a hidden trailing turn marker
and have no highlighted row. Local Next dev indicator can cover the phone log
button; this is not production qualification.

The broader source inventory and behavioural coverage ledger are private at
.superpowers/sdd/consolidation-behaviour-audit-20261027/. They explicitly distinguish
reviewed retirements, exact source matches, behavioural differences and unverified
flows. This is ongoing consolidation assurance, not a repository-wide all-clear.

## 1 December — Knight animation, roll payouts, dock landing and duel boards

At 1280×720 in the development sandbox, the opponent Knight exited after a
quick robber move. A rolled payout kept its acquisition rows hidden until
the last resource card reached the dock. The first purchased development
card landed at the centre of its slot after the dock opened.

The game UI, match routes, runtime and board-lab suites passed 939 tests.
The native snapshot suite passed nine tests with one external-model test
ignored. The local SettleGraph 009 worker returned a legal opening from
every board in the new catalogue. Production deployment remains pending.

## 1 December — sync log results with dice and card arrivals

The live feed shows the desktop dice result when both dice settle. Rolled
payouts, starting resources, Year of Plenty, and Monopoly update after the last
resource card reaches the dock. Action entries appear at the start of their
effects. Phone dice are static and follow the same snapshot as the feed.

Verified in the development sandbox at 1280×720 and checked the phone log at
390×844. The starting-resource and development-card checks used temporary
sandbox setup adjustments to reach the second placement and keep the correct
choice stage active. Both sandbox files were restored byte-for-byte afterward.

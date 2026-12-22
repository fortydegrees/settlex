# Project record and provenance

## 22 December 2026 — Responsive 1v1 play and replay

The [1v1 layout](MOBILE_1V1_REVIEW.md) uses the available CSS width and
height. Compact landscape reuses the portrait hands beside the board.
On desktop the measured hand can fold development cards into a fan. Trade
tracks the mounted feed and the hand, and takes priority over chat while
they move. A single scale for the fixed controls keeps text, hit targets
and animation anchors together on large displays. Board zoom stays separate.

Portrait tablets can fit the desktop hand before there is room for a
permanent sidebar. They reuse the centred board and float the existing
log and chat over it. The panels start minimized and keep their own
preferences so rotating from a docked layout leaves the island clear.
Opening them changes neither board geometry nor the space for Trade.

In compact replay the event appears once in the replay controls. Short
desktop replays start with the chart folded to leave room for the hand.
An explicit chart choice survives subsequent resizes in the same replay.

## 21 December 2026 — Responsive duels in GameScreen

Seated two-player phone and tablet matches use the same GameScreen, server
moves, player views, clock and effect runners as desktop. The compact layout owns
tentative choices and their presentation in `app/_features/game/mobile-duel`.
Board targets, the camera and moving pieces share one layout. The regular
replay, spectator view and larger tables keep their own controls. The study
supplies a local practice opponent and scene controls through the same UI.
The space available for the hand and feeds determines which controls appear.
Desktop duels reserve room for the minimum feed width when necessary. Opening
and closing a feed never changes the board camera. WebKit uses the same
projected dice faces as compact duels to keep the pips visible.
See the [scope, test routes and review notes](MOBILE_1V1_REVIEW.md).

## 21 December 2026 — Link previews and search

The website, rules guide, leaderboard, lobbies, invitations and games each
have their own card copy and canonical URL. The homepage alone publishes
the WebSite structured data. Lobby and game cards leave out players, settings
and results. Crawlers can read the noindex tags on those pages and on Account.
The sitemap still lists the homepage and guide.

The 1200 × 630 JPEG in `public/share/` is an export of the homepage artwork.
The old social renderer drew a separate board that drifted from the game.
For a refresh, render the final frame of `race-to-the-junction` with the
homepage preset, default theme, ports and `HomeDemoPieceLayer` on the table
background. At the output size, use tile size 90, board centre (594, 646)
and a clockwise rotation of 2.85°. Centre the white `BrandWordmark` at
(600, 104) with width 562 so it fits a square crop. Render at double size
and downsample. Use the first 12 SHA-256 digits in the filename and update
`SHARE_IMAGE_PATH` in `app/metadata.js`. The old `/opengraph-image` URL
redirects to the current export.

## 20 December 2026 — First replay reveal

At a live finish, a winning road, settlement or city settles for half a
second before the music starts and a gold glow travels from that piece
through the winner’s other pieces. The game prepares the viewer’s sound
during placement. A winning development card purchase or Largest Army
claim gets the same pause after the card or award lands. Only the buyer
sees the drawn card. A winning knight plays through for everyone even
though the game ends before a robber move. The log waits to announce the
outcome until the animation finishes. Card wins radiate from the centre,
as do resignations, which have no extra pause.
The winner’s visible portrait shines as the wave settles. On the winner’s
screen the final chime sends gold confetti from that portrait. The clock
follows sound playback. Muted games use the same timing. The result
fades in as the glow settles. Confetti continues falling behind the card
for about a second. Reduced motion and hidden tabs skip the celebration.
Reopening Results and seeking in a replay never trigger it.

On desktop, Results, Stats, Exit and the collapsed Replay header start
fading in with the result and take one second. The dialog keeps focus.
Dismissing it expands Replay at the usual speed, starting at the last event.
Later visits to Results preserve the player's panel choice. Phones keep
the compact tray on dismissal.

## 19 December 2026 — Postgame actions

Results, Stats and Exit stay at the top right with the replay panel minimised.
Results reopens the standings and actions for the next game. Exit goes home.
The stats sheet opens from Stats, the Results card or the replay panel
footer, even with the chart collapsed. Dismissing stats
returns focus to the shortcut used, or to Results if opened from the card.
Choosing a moment returns to the replay at that event.

Completed replays keep the small result card mounted so its victory point
icons load before opening. The card starts moving with the shared backdrop.
Hidden charts wait for the card to finish opening unless requested sooner.

Play again uses the original seat and match type. It requeues ranked players,
opens the bot picker or returns custom players to their original lobby after
the server confirms the room. The only link below the buttons is Back home.
Dismissing the live result opens the replay at the final event. Replay
preparation and retry appear on the board. Closing a reopened result keeps
the current event. Changing perspective grants no actions.

A separately opened archive uses Exit on the toolbar and keeps Return to
lobby where available.

## 16 December 2026 — Match openings and board lettering

The layout holds a fresh match opening in memory across the route change.
The matching board consumes the cue once, even when motion is skipped. A
reload discards the opening. Seat recovery and preferences are unchanged.

The wordmark and number squares use labelled SVG outlines from SettleHex J
Black and Outfit Black. The homepage poster and playable board share
`NumberTokenFace`. The square around it still owns the animation and shadow.
Regular text falls back to the rounded system face when available.

## 16 December 2026 — Live avatar reactions

The match socket carries a single preset reaction through boardgame.io's
existing seat authentication. The guard allows three per connection in
five seconds and counts text chat separately. A match-scoped listener
delivers each accepted symbol to its portrait before boardgame.io appends
chat messages. The sender waits for the same echo as other viewers.
Reactions have no game state, text entry, unread indicator, sound or archive
row. A muted or absent portrait discards events, with no catch-up on return.
Spectators can watch. Bots do not send reactions.

## 16 December 2026 — Resource display

Game settings keeps the existing browser preference and defaults to Icons at
every width. `ResourceHand` shares the same trade and discard decisions on
desktop and phone. Cards mode centres the held cards in a straight row in
`STANDARD_RESOURCES` order. The measured width determines how many copies
can sit side by side. When space runs short, only matching cards overlap.
Counts appear for hidden copies, mostly obscured faces and overlapping
groups larger than five. Revealed replay hands use the same layout.

The desktop hand uses 46px-wide development cards in both modes.
In Cards mode, resource cards share that width and baseline. Dock buttons
overlap the top 8px of the 80px bar. The live layout reserves room for
the dice before centring the hand.

Trade, Discard, Year of Plenty and Monopoly share the hand as their
containing block. Each drawer centres on the resources as far as the
avatar and rounded ends allow, then narrows to fit. In a narrow picker,
Confirm moves beside the heading so the five choices keep a full row.
Only Icons mode adds glass tiles behind resource choices.

For a playable development card, the front face lifts while the button
and its neighbours stay put. The local play animation takes its starting
position from that face before the hand changes or the phone tray closes.
The game move still receives only the card type.

Your own play stays face up above the dock or picker. Other players see
the back turn over and get a short look at the face even if the result
has already arrived. This timing only affects the presentation. The Knight
lands on the army icon. Road Building shows the remaining free roads from
the current move. Year of Plenty separates identical picks on the way to
the hand. Monopoly shows the total on the played card, including zero.
Reduced motion shows a stationary face and applies the result immediately.

For paid roads, settlements, cities and development cards, the buyer sees
the cost travel from their hand to the corresponding dock button. Use the
confirmed move and current ruleset. Picking up a piece, initial placement
and free roads have no payment. For a build, release the resources as the
piece settles and the hand updates. For a draw, pay before the emblem rises.

The development card forms around the emblem, pauses face down and turns
on the chime. The hand opens the landing space as the card name fades.
The return follows that space to the exact face size on desktop and phone.
Hold the buyer's log entry, development card count and points until landing.
During the purchase, suspend development card buys and plays. Leave End Turn
and other actions available. The server's normal capped turn bonus applies.
Reduced motion skips payment flights and shows the back and face in place.

Each actionable resource has one keyboard stop and one phone target.
In the resting hand, an individual card brightens under the pointer.
When a quick trade is available, the whole group brightens and lifts
together, and the cursor changes to a hand. Clicking any copy opens
the drawer with the best rate already selected.
During discard, pointing at a specific card lifts that copy and picking it
leaves its neighbours in place to slide together. The choice of copy
belongs to the animation. Only the resource type goes into the draft.

Every type keeps an invisible landing point even while absent. Committed
payouts reserve the final positions of the incoming copies before the hand
reveals their counts. Trade offers capture each departing face before the
hand closes the gap. The presentation uses the existing log holds and trade
callbacks, leaving move eligibility and server state alone.

An empty Cards hand shows a centred dashed rectangle with a hexagon.
On the first payout, the flying cards stay visible in their reserved
positions until the hand takes over. The outline fades in place and the
cards skip a second entrance. When the last cards are spent, they keep
their positions until the fade finishes.

`resourceArtwork` supplies the same faces to the HUD, rules, game log and
effects. The effects layer keeps the current preference for queued and
moving resources. Switching modes updates the artwork and landing targets
without replaying the effect. Drawer submissions capture the position of
each resource but leave the artwork to the renderer. A steal uses the
matching player-visible log entry for both the flight and the hand update.
Missing or private results stay face down.

Tiles, ports and chart keys keep the theme's symbols. During a payout the
first resource from each hex briefly replaces its printed symbol so a city
producing two resources only shows two. The symbol returns as the resources
leave, fade in place with reduced motion or are interrupted.

## 16 December 2026 — Results and Match stats

`PostgameReview` loads Results and Match stats together. The read-only
stats grid can prepare while Results is open. The dialogs crossfade in
place over one backdrop, which stays mounted if the switch is interrupted.
Reduced motion makes the switch immediate. Base UI owns focus and dismissal.

Closing stats returns to the replay at its current event. After a live win
it starts at the finish, waiting for the archive if necessary. The
Results button reopens the winner card. The replay panel has direct access
to stats.

## 15 December 2026 — postgame navigation and recorded scores

The result and match stats remain separate dialogs over one game board.
`PostgameGameBoard` owns the replay position. Selecting a moment seeks to
its recorded event. The timeline can be scrubbed to the end without
interrupting a drag. Stepping through to the end of an archive still
announces the winner once.

Both charts share event links from `deriveMatchStats`. Stats covers the
whole completed match. The replay graph includes victory cards only when
hands are revealed and the recording identifies the cards at every point.
For older imports, an award needs a matching logged action and a change of
owner in that frame. A generic finish needs a verified score crossing the
target before a build can be labelled the winning move.

Imported Colonist recordings keep all original frames for statistics and
diagnostics. Normal playback stops at logged actions, groups consequences
from the same snapshot and skips decisions and observation updates. Event
indices refer to playback positions. Frame indices still identify source
snapshots. The development card timeline uses the purchase turn and links
each card to its own recorded position, even for two draws on one turn.

Migration `0021_replay_chat_turn.sql` adds a nullable turn to archived chat.
The game server counts normal turn boundaries at message receipt, with zero
for setup. The replay shows chat through the selected turn. Older messages
remain visible because the moves have no wall-clock anchors for matching
their timestamps. A replay without recorded chat disables the chat button
without changing the player's saved preference for live matches.

Play again offers the original room only when the live match has one. The
server confirms the return. Ranked play and bot selection go through the
homepage, which owns account checks, queue entry and opponent selection.

## 15 December 2026 — visible hover feedback and recovery

On build 21, a 140ms underline using the movement curve completed roughly
three quarters of its fade in 33ms. The shared fade in `app/ui/theme.cjs`
spreads that change over 190ms. Rows retain their shorter entry and longer
trail. The pointer audit flags early completion in each direction for visual
review. Keyboard focus, input and game state take effect immediately.

`InlineNotice` uses `Presence` to fold a message, its spacing and any actions
together. `PendingLabel` shares one space between the idle and waiting states
of buttons and filter headings, avoiding a temporary row that would disappear
when navigation restores cached results.

## 15 December 2026 — returning to a game

The desktop log and chat open together for each new match. Saved dimensions
apply across matches. The open panels in the last save apply only to the
matching game, so refreshing a game preserves a deliberate fold.

The live placement runner holds a landed piece until the board commits
its replacement. The board releases the temporary artwork before paint.
The event queue and the timing of the player's next action stay unchanged.

The game checks the browser's audio context after the first unlock as well.
Input or a return to the tab can resume suspended audio. Mute still applies.

## 15 December 2026 — desktop game log and chat

`DesktopFeedStack` positions the two feeds below the game utilities without
moving the board or turn controls. It keeps both feeds mounted when folded.
The rail saves the user's height choices as fractions of the available
space. The divider redistributes that space.
The lower edge changes only the bottom open panel.

`FeedPanel` still owns following the latest entry and animating arrivals.
The live desktop log adds a centred return arrow with a short, interruptible
scroll. The welcome line belongs to the local chat view and does not enter
the transcript, replay or unread count.

## 15 December 2026 — match and lobby chat

`lib/shared/chatModeration.js` owns a deliberately narrow English filter.
The composer checks on submit, before the lobby outbox shows its optimistic
row. A block clears the input and shows the sender a private notice above it.
Edit restores the original draft. The private notice and recovery copy
expire after five seconds or as soon as the sender begins a new message.
The socket guard and the lobby service independently enforce the
same rules before storage or broadcast. Only the masked version of a strong
swear reaches the match archive. Chosen usernames use the slur check.

Mute is a private display and sound preference for this tab and room. Match
seats identify speakers. Lobbies provide a room-specific key shared between
the seat and chat rows, including spectator messages, without disclosing
account IDs. Keep muted messages in the sound cue's seen set so unmuting
stays silent. Activity, game logs and host removal actions stay available.
Chat names, opponent boxes and lobby avatars share the player menu. Public
profiles open in a new tab so the current match or lobby stays open.

## 15 December 2026 — verifying visible transitions

The 3 December interaction rules apply to the moving parts inside a control.
A badge changed opacity while its feedback class transitioned other properties.
A new chat line could finish fading before it scrolled into view. Both could
pass checks of the final state. [Check intermediate frames](TESTING.md#visible-transitions)
in the composed surface, including the way back. The static UI policy covers
tokens and the migration ledger. It cannot establish what the player saw.

For in-flow messages inside a resizing dialog, `Presence` folds the message
and its spacing. The outer `ResizeRegion` follows that fold directly to
avoid a second, lagging resize. Account Entry / Passwordless Feedback
exercises both directions with and without reduced motion.

## 14 December 2026 — signing in with the same email

Better Auth can attach a new sign-in method to the same SettleHex user
when both sides verify the address. Discord must confirm verification.
For Google we accept verified Gmail and Google Workspace addresses.
[Google's guidance](https://developers.google.com/identity/sign-in/web/backend-auth)
explains why a third-party address needs separate proof of inbox access.

We check the provider on first registration too, so an unverified login
cannot stay attached when the inbox owner later signs in. This leaves
guest profile transfers and game history separate from provider linking.
The optional email code endpoints use Oracle Email Delivery over HTTPS.
The web process uses the London VM's instance identity and a single approved
sender. Only the web service reads the optional provider settings in
`.env.auth`. Existing password sign-in continues to work without this file.
The integration tests use a local inbox and simulated provider responses.

The sign-in handler waits for the mail provider to accept a message before
showing success. Better Auth generates and consumes the six-digit code. It
expires in five minutes and allows three attempts. PostgreSQL reserves a
send before issuing a code, so simultaneous resends cannot invalidate a
code already in the inbox. We allow one send per 30 seconds and six per
hour per address. The throttle stores a keyed digest and clears entries
older than a day on subsequent requests.

Each message also includes a login link. Its encrypted URL fragment
represents the same code. Using either option spends both. A matching
short-lived browser cookie allows one-click login. In a different browser
the player confirms the address first, so a preview cannot spend the link.
The subject stays the same across requests. The email body shows the code
and a simple login link, with a plain-text alternative.

The application reserves at most 3,000 sign-in messages per UTC month
across all inboxes. A failed send counts towards that budget. This only
limits SettleHex sign-in requests and cannot cap other Oracle usage.

After a successful email code or provider callback, a returning player
can switch from a guest to their existing profile. Both histories stay
separate. A first login still claims the guest profile, and the older
password upgrade retains its conflict check.

The header, ranked prompt and account page share one Log in dialog when
email codes are available. Returning players go straight back to the page
after Google, Discord or a code. A login link can open a fresh tab, so it
briefly confirms the saved avatar and username there. New players choose
their own username in a blank field.
For a new email, Better Auth consumes the code before offering
profile setup. The form holds a single-use, five-minute proof in memory.
Only Done redeems it and claims a guest. Closing the form or choosing
Use another email leaves the guest intact. If another sign-in method
registered that address during setup, the existing profile wins.

Google and Discord links retain the provider subject and discard the
provider tokens. They are used for login only. A loopback development
server can send mail through a private Unix socket for testing. Production
always uses the instance principal directly.

## 13 December 2026 — opening a fresh duel

Ranked search and Play vs Bot keep the existing Next navigation to
`/g/[matchID]`. The shared layout holds a snapshot of the homepage board
while the game connects. A player already seated when a lobby starts
keeps the room in view until the server confirms entry. The settlements
then lift from the two avatars and meet on the same centre hex.

The first synced player board takes over once the pieces meet. The
outward wave and the existing opening cue start together as the layout
uncovers the board. Navigation, joining, ready-up and turn clocks proceed
independently.

The scene lives only for that navigation. Reloads, reconnects, other
routes and archives cannot recreate it from storage. Reduced motion or a
hidden tab skips the visual sequence. The first board input ends the
reveal immediately and still reaches the game.

## 13 December 2026 — homepage duels and rules guide

The wordmark links home. About explains the duel settings and links to the
public source. The public guide uses the default duel rules. The same guide
inside Game rules uses the current match settings, so players can look up costs
and limits without leaving the board.

The homepage plays three authored sequences of visible builds on the existing
island. Placement tests check the board topology against game-core. Playback
needs no match, bot or simulation. The first contest and city upgrade supply
the reduced-motion still.

## 12 December 2026 — lobby recovery and avatar choices

A failed lobby creation returns the player to Play or Lobbies with a
dismissible retry banner. Retry keeps the attempt ID so the server can
return an already-created room. The directory explains removal inline.
Following an invite still checks whether the server allows another visit.

Profile setup and editing share the same emoji picker. All emoji loads the
local Unicode catalogue on demand. A choice stores the complete sequence
in the existing avatar field. The picker and saved avatars share the same
artwork. We keep the original SVGs and use local Fluent sheets for other
matches, with device emoji for uncovered sequences. See
[notices](../third-party-notices.md).

## 12 December 2026 — choosing a profile at signup

After email signup or a new provider login, the player can replace the
suggested username and choose an emoji. The account already owns the
suggested name, so a name conflict only retries the profile update. Closing
the editor keeps the saved identity and cancels any pending ranked search.
Saving continues that search. Returning players skip setup.

## 12 December 2026 — game audio delivery

Sound themes keep plain file paths so dice timing and custom overrides
continue to use stable keys. The browser adds a per-file content hash at
the point of loading. Next grants a year of immutable caching only when
the path and hash match. The board preloads common cues while idle, skips
loading when muted and requests award and result clips on first use.
Changing mute keeps the same audio manager and its decoded buffers.

## 11 December 2026 — numbered guests

New guests get a server-assigned name such as `Guest 4821` and the 👤 avatar.
The header shows that face and name beside a separate Sign up button.
`PlayerAvatarEmoji` uses the same SettleHex artwork in the lobby, on the
board and on the profile. The seat colour stays separate. Repeated name
collisions allow five or six digits. The space is reserved for generated
guest names.

Signing up replaces the guest number with an editable player name in the same
transaction that transfers the profile. Existing guest names from before this
change stay intact because players could previously choose their own names.

## 11 December 2026 — ranked 1v1 requires a signed-in account

Play Online asks visitors and browser guests to sign in or create an account.
Successful authentication continues their search. Dismissing the prompt creates
no guest or seat. Both the public queue and direct ranked seat admission check
the account. Bot games and friend lobbies still support browser guests.

## 9 December 2026 — lobby seats across tabs

Opening a lobby returns the account’s existing room when it already holds a
seat. An account-scoped PostgreSQL transaction serializes competing create
requests. The directory shows the viewer’s open rooms first, including private
and full rooms, with a Return action.

Host and guest tabs request the native close warning. Each tab reports its own
presence. Once the last tab departs, the host has six seconds to reload before
the next seated player inherits the room or the empty room closes. A lost
departure falls back to the five-minute seat timeout.

## 9 December 2026 — lobby navigation and ranked search

Leave and public Join can mount the destination before its URL commits. The
same component handles early clicks and stays mounted when navigation finishes.
The room API confirms the seat and its permissions. Ranked search owns the
Play Online indicator until an opponent is found or the player cancels.
## 9 December 2026 — turn inputs during animation

The server-confirmed stage supplies opening placement targets, both Road Building
placements and End Turn after an ordinary roll. The turn prompt and clock follow
that actionable stage. Each landing animation owns its piece until it finishes.
Paid builds, purchases and trades keep their existing payout timing. A seven
still requires the appropriate discards and robber move before End Turn opens.

## 8 December 2026 — feedback for server-backed controls

Lobby seat edits carry the seat visit and an expected edit version. A confirmed
reversal advances that version even if the stored value already matches, so a
delayed earlier write cannot undo the reversal. Lobby chat reconciles sender
request IDs across the live stream and HTTP. Interrupted duels verify the
credentialed seat under the match lock before releasing it or starting a fresh
search. URL-backed filters share a client transition. The
[interaction patterns](DESIGN_SYSTEM.md#controls-that-contact-the-server)
describe which behaviour to reuse.

## 4 December 2026 — development-card choice timing

Road Building, Year of Plenty and Monopoly each add ten seconds to the turn clock when played. Choosing resources or placing roads spends that same time. A match with its clock off leaves these decisions untimed.

The resource picker sends each edit privately to the server. At expiry Monopoly uses the latest selected type, or draws a random type from all five. Year of Plenty keeps selected cards and draws any missing cards from the available supply. A player who reconnects sees their latest accepted picks. Only the final choice appears in the game feed and public replay.

## 4 December 2026 — public duel ratings

Public matchmaking registers each new room. Archiving consumes that registration
and applies Glicko-2 to eligible human duels under ordered account locks. Each
seat's before and after values live with its archived result. If an older game
arrives late, the next transaction applies it to the current rating and
preserves the latest activity date and all previously published results. The public board,
profiles and result cards read those values. Guest claims carry the account
history and resolve old IDs on live seats. Migration `0014_duel_ratings.sql`
starts with an empty ledger. See [the rating decisions](../proposals/rating-system.md).

## 4 December 2026 — the trade drawer sits on the hand

David asked for the trade drawer to join the hand the way discard does. While
it is open the dock's buttons hide and go inert, and the drawer sits directly on
the hand strip at every width. Both hosts mark the open drawer with
`data-hand-drawer="discard|trade"`, which drives the shared layout. Closing is
the drawer's × (a 2rem button with a 2.75rem target) and Esc. For keyboard
users, focus moves to the first card they can give when the drawer opens from
the dock, and back to Trade (`data-dock-action="trade"`) when it closes. This
replaces the 3 December choice to keep the dock visible.

## 3 December 2026 — bank trade drawer

Bank and port trades moved from `TradeDiscardModal` to a trade mode of the
resource-action drawer. `useTradeDrawer` owns the open state and the give and
receive picks, `tradeSelection.js` holds the pure selection rules and
`actionStripChoice.js` chooses what the strip shows. The old dialog keeps the
discard and the phone Year of Plenty and Monopoly picks. The dock stays visible
while trading so Trade can close the drawer, and the drawer sits above the dock
on desktop and phone. Card flights start from the drawer's cards. The move is
unchanged: `maritimeTrade({ give, receive })`, with no engine, runtime or
server change.

## 1 December 2026 — desktop discard and postgame

The game screen owns one discard draft per match, seat and turn. The phone and desktop
resource bars share the drawer and keep the draft across viewport changes. The server
validates the submitted resources and supplies the cards actually discarded
on timeout. Passive seats read their pending status from the same game state.

Desktop results and the replay library share a match statistics sheet.
`deriveMatchStats` reads the full archive and the replay timeline. Moment links
use the same event indices as the replay controls. The archive's start and end
timestamps supply elapsed time. Native and notation purchase rows carry the
card identity, with the existing player-view masking applied before live
delivery. Older records can recover an unambiguous purchase from adjacent frames.

## 18 November 2026 — seat recovery and concurrent writes

Seat occupancy follows the live lobby name. A released seat can keep its old
account snapshot for history. The next occupant receives a new seat credential
scoped to the game's canonical URL. Legacy replay links redirect there so a
signed-out participant can still recover their seat perspective.

Match mutations use a dedicated PostgreSQL connection pool for advisory locks.
Nested locks share the outer transaction. Migrations also serialize, and
account renames update the current name and its history under a row lock.
Archived results preserve both seat snapshots when an account has disappeared.
These paths were exercised on disposable PostgreSQL 16.2.

New matches persist `G.runtimeVersion` in the initial game state. The live
reducer and archive reader use it to keep the same rules for the life of a
match. Unversioned games retain their historical setup, robber and turn
progression. The replay tests include the next recorded move after each point
where earlier rules produced a different state.

## 2026-11-17: live game transport and per-match seed

The live socket validates match access, move ownership and payloads before
forwarding them to the game runtime. Sync replies include the current player
view. Each match has an independent server-generated seed. Chat storage and
socket frame limits bound the amount of network input held by the server.

Tests cover normal play and reconnects over the real game transport, spectator
views and independent match seeds.

## 2026-10-31: feed access and chat draft ownership

`LeftMetaRail` owns unsent chat text for the actual match/viewer identity,
above desktop and mobile feed hosts. Tabs, drawer dismissal and responsive
host changes retain the draft; send and identity changes clear it. Standalone
`ChatPanel` consumers retain local draft state.

Feed hosts follow GameScreen's existing live 640px/replay 1024px layout choice.
Compact neutral views reuse the cockpit's Log/Chat controls; a bottom opponent
and the game-over cockpit keep those controls in layout flow. Gameplay command
eligibility, mobile presence and feed scrolling retain their existing owners.

## 2026-10-31: live-game tab resume

Hidden live-game updates now drain the existing effects queue and advance the
board immediately. Owned GSAP effects finish through normal completion cleanup;
deferred paint work belongs to the same scope. Returning clears overdue queued
work and settles active effects silently, rather than replaying a backlog.
Dice and purchase reveals settle locally. All audio cues remain eligible while
hidden; the former per-cue `allowWhenHidden` policy is removed. Browser audio
unlock/mute and OS suspension still apply.

This is separate from the homepage's intentional visible-time pause/resume
scheduler. No global GSAP changes, replacement queue, polling, transport changes
or feed-scroll changes were introduced. See the game README and PROGRESS.md.

## 2026-10-31: manual discard clears idle grace

Idle presence recognises a server-accepted `discardResources` move outside the
roller's turn. It resets the discarding human's strikes and cancels their idle
forfeit timer; the normal presence snapshot closes the client warning. Automatic
and rejected discards do not acknowledge presence, and the roller's turn keeps
its own human/automatic activity accounting.

## 2026-10-31: game overlay and resign feedback correction

Game effects and placement previews now use named layers below shared dialogs.
Danger buttons inherit primary-style hover feedback through the shared recipe;
desktop Resign uses the same game-utility material as the top-left controls.
See DESIGN_SYSTEM.md for the maintained contract and PROGRESS.md for checks.

This maintained record links contributor guidance and source identity. Add concise architectural decisions, verification outcomes and outstanding provenance questions here. Keep detailed private operations and research receipts in their owning private archive. Historical originals remain preserved in the private recovery ledger; this record does not replace their evidence.

## Contributor guidance

- [Repository overview](../../README.md) and [contributing](../getting-started.md)
- [Architecture](../architecture/overview.md) and [theme and sound customization](../customization/themes-and-sounds.md)
- [Testing](TESTING.md), [UI context](UI_CONTEXT.md) and [Storybook](STORYBOOK.md)
- [Bot model installation and rollback](BOT_MODELS.md), [native runtime](../../native/settlegraph/README.md) and [source and model provenance](../../native/settlegraph/PROVENANCE.md)

The runtime source, observation/action contracts, model identities and rollback instructions remain in those maintained guides. Removing historical research logs does not establish model strength or change the serving contract.

## Source and artwork records

[Third-party notices](../third-party-notices.md) preserve the bundled font and
adapted board-spec notices. David Pratt created the current 60 settlement, city and road SVGs in
Inkscape. Native source and model identities remain in their own provenance guide.

## Verification and historical records

[Public verification record](../VERIFICATION.md) states completed implementation checks and remaining limits. Detailed internal logs/study receipts are preserved privately; this concise record does not contain their full accumulated decisions. Record future concise product decisions here and use the owning source/surface guides for current detail. Publication/license/asset decisions remain unresolved.


## Private LLM duel controllers — 25 November 2026

Hosted model choices are assigned to individual bot seats. The web server authorizes the match creator and signs the model/seat assignment. The game server verifies the assignment, projects seat-visible data and validates the selected legal choice through normal match dispatch. Provider credentials belong to the game server. The local development UI exposes these seats in unlisted two-player duels via the existing bot entry. See [bot configuration and limits](BOT_MODELS.md#play-a-private-hosted-llm-duel).

Opening decisions can span consecutive placements by the same seat in snake order. Each settlement and road remains an individual authoritative move. The controller discards a continuation if the expected placement or revision changes.

Post-roll seats may propose up to six semantic actions. The controller validates each against the live legal moves and the result of the preceding action. Both providers share the versioned decision protocol and signed hosted seats receive equal shares of the match request cap.

The local seeded runner uses the same registration and dispatch for hosted models
and the historical 004 checkpoint. A shared credit ledger bounds concurrent game
costs. Traces record what each seat could see, its decision and the applied moves.
Protocol v2 covers every legal discard and describes scoring, public bank stock,
shortages and recent rolls. Protocol v3 exposes available build sites before payment and the seat’s effective port rates. Both providers receive the same facts when planning a trade followed by a build.

The hosted OpenAI adapter gives the three qualified models an explicit cache breakpoint after the public board. The runner records the transport separately from the versioned game observation so a benchmark can identify changes in either.

Protocol v4 adds the resulting count of the resource given to each maritime trade label. This makes the cost of a trade visible when planning a later build, including exchanges that spend the last card of a required resource.

Protocol v5 requests one listed post-roll choice when every legal first move ends the turn or resolves a development card. Future build targets are reserved for requests that can begin a plan. The controller still validates and plays a queued terminal action against the live state.

Protocol v6 constrains single-choice output to the exact IDs in the current legal menu for both providers. Menus with the same number of numbered choices use the same schema. The server independently validates the returned ID and applies the move through the game engine.

### Player memory and table talk — 26 November 2026

Protocol v7 adds an editable private note to each seat and delivers the public game events it witnessed between decisions. Players retain responsibility for interpreting evidence about opponents. A model can attach speech to its first selected move. The internal reducer records the remark atomically with that move, and the replay reveals it at that point. Competitive tables allow silence. Exhibition tables invite occasional remarks. Tournament reports record the protocol for each seat, the reasoning allowance, and the table talk setting.

## Current source owners

`lib/game-runtime/README.md` describes game registration and adapters shared by
server, browser and replay. `app/_features/game/board/README.md` describes board rendering,
geometry and placement previews; GameScreen remains the screen composition owner.
See [notation](../notation/README.md) for the maintained experimental reader,
exporter and additive archive sidecar. Attribution and format limits remain part
of those contracts. Migration 0009 passed the [local database checks](../VERIFICATION.md).

## Artwork credit and reference cleanup — 21 October 2026

Removed two unused legacy number-image URL helpers. Privately archived 36 old
brand-comparison, piece/icon-design and brainstorming files with verified
byte-for-byte recovery. Updated the documentation index and retained-history
guide. No board art, gameplay behavior or asset licence changed.

## Local tooling and public source — 21 October 2026

Personal agent skill collections, Codex hooks and the optional design-converter
bridge are privately archived and excluded from the tracked repository. Removed
the converter-only package type entry and the Codex-hook-specific test. Product
release scripts, Storybook, GitHub Actions and application source are unchanged.
`AGENTS.md` now provides a short repository guide without requiring a particular
agent installation. The README's presentation remains a separate editorial task.

## Contributor documentation cleanup — 21 October 2026

Privately preserved dated plans, stale handoffs/backlogs, superseded notation
proposals, early design/writing notes and historical Puffer writeups. Current
architecture, notation, UI, testing, operations and provenance guides remain.
Moved the useful UI verification matrix into the testing guide and removed two
unregistered browser scripts tied to obsolete lobby controls. Recovery reuses
existing private history for exact matches and archives only distinct versions.

## Retired experimental routes and Puffer — 21 October 2026

With David's approval, privately preserved and removed the board editor,
home-table, sidebar-connection and underlay-waves experiments, plus Puffer's
training, inference and server integration. The homepage and match creation now
use SettleGraph only; its existing availability flags remain. Removed the
Puffer search rescue and arbitrary lobby bot-fill action. Existing server stage
auto-moves handle inference failure without a Python backend. Historical bot
names in archive/identity fixtures remain valid saved-game data.

Removed the two editor-only dependencies. Current artwork, sandbox, effects lab,
Storybook, native runtime, engine and maintained contributor guides remain.

Focused bot/default and match-route checks and all eight rendered lobby lifecycle
stories passed. UI policy, all 169 engine tests, all 201 app test files and lint
passed. The server suite passed 352 tests and skipped 18; its unchanged real-worker
notation test exceeded the converter's 30-second timeout, including in a separate
run. No notation code or timeout was changed in this retirement.

## Compact archived replay consumers — 22 October 2026

Finished-game page, legacy replay links and post-game replay fetch now prefer a
validated complete compact record. One shared selector checks participant seats,
winner and drawable geometry, then sends the record for browser reconstruction.
Old, unavailable or invalid records retain controller-history fallback. Native
archives remain stored; this is a consumer integration, not a storage cutover.

This batch initially tied the visible transcript to the selected log prefix;
that decision was superseded by the 27 October full-transcript restoration below. Finished replays
reveal recorded hands by default, with a perspective toggle; masking is a viewer
policy, not an information-access boundary. Incomplete prefixes have no results.
Replay dice follow the selected position, and phone players scroll horizontally.
The maintained notation guides and integrated Storybook examples own the details.

Local engine/server tests, all 206 app test files, UI policy and lint passed.
The saved-record comparison matched every native gameplay row and rendered text
for the retained complete example. The production build passed with the existing
build-time placeholder facility; no live credentials or database were used.
Real PostgreSQL migration/write/read qualification remains outstanding because
no local PostgreSQL server or Docker daemon was available. The previously timed-out
notation worker passed with its unchanged 30-second deadline in both diagnostic
and combined runs; the earlier failure's cause remains unproven. No deployment,
backfill or public release qualification is implied.

## 2026-10-23 — app feature ownership

Replaced the SettleHex implementation umbrella with `app/_features/` owners for
home, account/profile, match lifecycle, game presentation, replay, theme and dev
surfaces. See `app/_features/README.md` for the source reading path. Existing
URLs and development guards remain in thin route adapters; persisted names,
CSS selectors and runtime identities are unchanged. `GameScreen` retains screen
orchestration and deferred surfaces. The purchase reveal and its snapshot helper
are colocated under game effects; cards own the shared `CardIcon` and hand renderer.
Pure compact replay adapters and shared text/alert models now serve browser and
server consumers from `lib/`. Rules, notation and authoritative privacy retain
their existing owners. Runtime tests moved into the server/lib lane without
changing the runner; the game UI shorthand is now `pnpm test:game-ui`.

The organisation pass retained all 318 test files and 36 story files. Combined
qualification passed 160 app test files, 174 engine tests, and 614 server/lib
tests with 18 environment-dependent skips, plus UI policy, lint, Storybook and
a production build using server placeholders. Production HTTP checks preserved
the five dev-route and scenario-API guards. Browser checks covered purchase/card
privacy, home/account/profile, matchmaking/reconnect stories and complete/prefix
replays at desktop and phone sizes. Independent source review found no behavioral
or architectural issue; a whitespace check and an existing mobile story's portal
query were corrected. This is local qualification, not real-PostgreSQL, physical
device or deployment evidence.

## Current design guidance (23 October 2026)

DESIGN_SYSTEM owns product intent and interaction responsibilities. The old brand guide is a compatibility pointer; use the catalog, production stories and current owning components. Shared feedback belongs to shared controls; game-event choreography belongs to effects. Review control families and whole journeys, including keyboard order, repeat input and reduced motion. Trade/discard and game-over composition remain design work.

The private UI polish review sampled account, trade/discard, results and replay. Its proposed fixes are not implementation approval or a whole-product audit. Preserve that evidence privately; this naming pass does not implement visual changes.

## 2026-10-23 — current SettleHex identity and compatibility

Current product prose, packages, configuration, browser keys/events and developer
URLs use SettleHex, `settlehex`, `SETTLEHEX_*` and `/dev/...`. Existing environment
values remain fallback inputs only when the canonical key is absent, including
Docker, Compose and promotion scripts. Browser migration preserves preferences,
identity and recovery hints in separate import slots so migration cannot replace
new canonical writes; per-key deletion barriers prevent a stale tab from
restoring released credentials even after a partial migration failure. These
hints never replace server authorization. Old dev bookmarks redirect only in
development; canonical and old dev pages remain unavailable in production.

Persisted game registration, HAN/CGN schemas, replay envelopes, the production
database volume and match-lock namespace retain compatibility. Existing deployed
paths, real remote URLs, captured records and upstream native identities remain
accurate. No dependency versions, remote state or production services changed.

Qualification passed all 160 app test files, 174 engine tests, 34 UI-policy
tests, lint, the production build and the Storybook build (226 entries). The
server/lib run passed 647 tests with 18 environment-dependent skips; its real
notation-worker test still timed out. A diagnostic using 232 byte-verified
pre-migration source files also exceeded the unchanged 30-second deadline in
this environment. This remains an unresolved qualification limit, rather than
a reason to alter archive behavior during a naming migration.

Production HTTP checks passed for all canonical/legacy dev guards, retired
routes, the scenario API and the homepage redirect. The legacy preference/seat
recovery story passed in development Storybook with controlled external
boundaries. Independent review findings were fixed and reviewed again. Local
qualification does not establish real-PostgreSQL or production deployment
readiness.

## 2026-10-26 — board geometry and viewport helpers

Board geometry now derives vertices and edge midpoints from one clockwise hex
polygon, with the existing road-art inset. Viewport measurement keeps the
1280×720 unmeasured SSR fallback, measures before visible browser layout and
removes its resize subscription on unmount. Unused named viewport helpers were
removed after checking their consumers. Public provenance pages now describe
current source, artwork and bundled notices; detailed historical comparisons
and earlier documents remain privately preserved.

Focused qualification passed 160 tests, lint and UI policy. Browser checks covered
SSR fallback, hook lifecycle, home/game/replay resizing and Open Graph rendering.
This follow-up did not repeat database, full-build or deployment qualification.

## Full replay transcript restored — 27 October 2026

The replay log is a full-record navigation surface, independent of the selected
board position. Keep every recorded entry available while seeking, highlight
the selected event, and apply the existing perspective masking to the full
transcript when reveal is off. An incomplete capture exposes all of its recorded
entries without enabling results. Live-game logs are unchanged.

Consolidation had retained the compact-archive branch's prefix-only consumer and
its tests, losing the former primary's full-transcript override. Restored the
consumer boundary and changed the tests to protect user intent. Native and
annotated timeline tests failed before the fix; the partial-record case also
failed. All pass after repair. Actual desktop and phone replay navigation from
early to later rows and back is verified. Winning-row highlight is a separately
recorded pre-existing limitation, not fixed by this repair.

Future consolidation review must account for every prior runtime owner and its
consumers, including unchanged files inherited from another branch. Agent-written
notes and green tests are not approval to alter existing product behaviour.
Private audit receipts: .superpowers/sdd/consolidation-behaviour-audit-20261027/.

## 2026-10-29: simplify root ownership

Moved the full duel board catalogue beside its generated runtime catalogue in
`lib/game-runtime/setup/catalogs/`. Homepage release notes now live in
`app/_features/home/`, and default bot metadata beside its loader in
`lib/server/bots/`; release/deployment consumers follow those paths. Historical
release comparisons still read the previous path when needed.

Sound-authoring recipes and auditions are preserved outside the repository;
`public/sounds/` remains the shipped audio library. Private local state, agent
scratch work and design/audio studies are explicitly ignored. No release copy,
game rules, asset rights or deployed services changed.

## 2026-10-30: make repository checks opt-in

Removed the automatic push/PR verification and UI-policy workflows. The local
test, lint and verification commands remain available, and the manually triggered
deployment workflow retains its checks. The existing notation-export test failure
remains unresolved; removing automatic runs does not establish that tests pass.

## 2026-10-30: use an unversioned native source directory

Renamed the native source directory to `native/settlegraph/` because the worker
supports both V2 and V3 models. Updated Docker, local worker-path defaults,
commands, tests and documentation. Binary names, environment variables and model
contracts remain unchanged; this is a source-directory rename.

## 2026-10-30: Docker quickstart for local play

Root `compose.yaml` starts the existing website and game server with PostgreSQL
and a one-shot migration service. A shared local development image omits the
native bot build and model mounts. All published ports bind to localhost;
production Dockerfiles and deployment configuration are unchanged.

Verified a source-only build, automatic database setup, browser-to-browser friend
joining and settlement propagation, public matchmaking, timer/idle API access,
and restart with accounts retained and no pending migrations. This qualifies
the local quickstart on Linux arm64, not a production release or a full game audit.

## 2026-12-01: freeform boards for new public and bot duels

New public 1v1 tables and SettleGraph games share the `duel-fair-freeform-v1`
catalogue. The existing `duel-fair-v3` evaluator ranked 6,000 seeded
freeform boards with the SettleGraph harbour layout already applied.
The catalogue contains the top 128 symmetry-distinct boards. The ranking
uses heuristic balance estimates and allows adjacent red numbers. The
runtime and native worker still read the official-spiral board ID for
saved matches.

Regenerate the catalogue from the repository root.

```sh
pnpm board:lab:generate --family freeform-native-ports --count 6000 --run-id duel-fair-freeform-v1-source
pnpm board:lab:catalog --run-id duel-fair-freeform-v1-source --family freeform-native-ports --catalog-id duel-fair-freeform-v1 --size 128 --data-output lib/game-runtime/setup/catalogs/duel-fair-freeform-v1.json --runtime-output lib/game-runtime/setup/catalogs/duelFairFreeformV1.generated.js
```

## 2026-12-03: one interaction grammar for the whole product

Every interactive element now follows ten verbs (hover, press, focus, select,
open, close, reshape, arrive, update, wait) and three button weights (heavy,
solid, quiet), recorded in `DESIGN_SYSTEM.md`. Approved changes from the
previous behaviour: a separate 90ms press, 160ms accelerating exits, a 55% row
hover wash that fades in 120ms and out 240ms, and a switch thumb that
overshoots and stretches. Focus rings stay keyboard-only and unchanged. Shared
owners adopt the targets in a follow-up site-wide sweep; feature code must not
set its own timing.

## 2026-12-03: custom game lobbies, owned by the website

Custom games and Play a Friend use lobbies at `/lobby/:id`. A lobby is a
waiting room the website owns, in Postgres (`lobbies` and `lobby_seats`,
migration 0010). The boardgame.io match is only created when the host
presses Start.

- **Why not a boardgame.io match.** A first version kept the lobby in a
  match's seats. Two limits ruled that out once hosts could change rules
  while people wait. A match fixes its `setupData`, and builds its board, at
  creation. A seat's data can only be written with that seat's own
  credentials, so the host role could never move to a guest.
- **Settings.** `lib/shared/lobbySettings.js` defines board, dice, turn
  timer, points to win, discard limit and first player. It also defines the
  Duel and Standard presets. A preset is just a set of values: matching
  values are that preset, and anything else is "custom". Every setting maps
  onto something the game already reads per match:
  - `boardSourceId`;
  - `setupData.rules` (VP target, discard limit, dice mode), applied over
    the duel ruleset in `resolveModeSetup` and validated there;
  - `setupData.gameSettings.turnTimer`, which the TimerManager reads through
    `TURN_TIMER_PRESETS` in `server/stagePolicy.js`. "Off" keeps only the
    pre-game auto start.

  First player decides which lobby seat becomes game seat 0. Player trading
  is not offered: nothing in the game plays domestic trades yet.
- **Who may do what.** Every action is authorised by the signed-in account,
  guests included. The host changes settings, visibility, closes and starts.
  Each player picks their own colour, which the server refuses if it
  conflicts with another seat's (`colorsConflict`). Guests toggle ready. A
  settings change un-readies every guest, so nobody starts a game they didn't
  agree to.
- **Host hand-over.** When the host leaves, or their page stops checking in
  for 5 minutes, the longest-waiting guest becomes host. The last one out
  closes the lobby. A host closing the lobby while a guest is seated is asked
  to confirm, and is offered Leave instead.
- **Starting.** Start creates the match (always unlisted) and joins every
  seat server-side, in first-player order, with each seat's chosen colour.
  Each player's credentials stay in their lobby seat until that player's own
  session collects them through `enter`, which also sets the credential
  cookie. A failure part-way rolls the lobby back to open.
- **Live updates.** An open lobby page follows a server-sent event stream
  (`/api/lobbies/:id/events`). Every lobby write sends a Postgres `NOTIFY`
  inside its transaction, so it goes out only when the write commits and
  reaches every web process. One `LISTEN` connection per process fans out to
  the open streams (`lib/server/lobbies/lobbyEvents.js`), and each stream
  re-reads the lobby as its own viewer, so nobody's view is shared. A stream
  also re-reads every 15 s: that is the seat's check-in, and it catches "Away",
  which comes from time passing rather than from a write. The page polls every
  1.5 s only while its stream is down. Changes reach other players in well
  under 0.1 s locally.
- **Visibility and watching.** Private lobbies are reached only by link.
  Anyone with the link can watch once the game starts: the lobby page sends
  visitors to the spectator board. The public Live list comes from the lobby
  table and checks that the game is still running.
- **Known gaps.**
  - A match whose Start failed part-way is left on the game server.
  - Lobbies and seats are never deleted; closed rows stay as history.

Play a Friend now creates a private lobby. The friend-challenge routes, invite
screen and pending-invite storage are removed (3 Dec 2026). Matches made as
invites stay in storage, so `isFriendChallengeMatch` still keeps them out of
public lists, matchmaking, alerts and the join route, and an unaccepted one
shows "This invite has ended". Accepted invite games play and replay as usual.

Review fixes (3 Dec 2026):
- Lobby rows follow a claimed guest (`ON UPDATE CASCADE` on both account
  references in 0010), like every other reference to `accounts`.
- Start holds no lock while it talks to the game server. It claims the lobby
  with a 45 s lease (`starting_at`, `start_token`) under the row lock, creates
  and fills the match with an 8 s timeout per request, then records it under
  the lock if the lease is still its own. A failed start releases the lease,
  and a lapsed one frees the lobby. Other changes are refused while the lease
  holds. Reads take the lock only when they have something to write.
- Ready carries the `settingsKey` the guest was shown; a stale key is refused.
- The public list leaves out stale and full lobbies in SQL, before its limit;
  abandoned lobbies are closed in bulk at most once a minute; the list is shared
  for 3 s and liveness for 30 s. The original limit was three open lobbies per host. The
  hourly creation limit is 20. Guest accounts are still free to make, so a per-IP limit is still
  open.
- `/api/matches/join` refuses lobby games: their lobby hands out the seats.

Custom rules reach notation (3 Dec 2026). A record whose victory target or
discard limit differs from its profile is HAN `version: 2` with `overrides`
(`victory`, `discardAbove`); records on profile numbers stay version 1, so a
version-1-only reader rejects an overridden record instead of misreading it.
Before this, every lobby off Duel's numbers, including 1v1 Standard (10 points,
discard 7), fell back to the legacy replay.

The homepage's top link row leads with the site pages from `SITE_NAV_LINKS`
(Lobbies, Leaderboard) ahead of the outside links. The full shared site header
on the homepage still waits for the homepage rethink.
## 2026-12-03: player profiles and game history read the archive

`/u/[username]` and `/u/[username]/games` (with `GET /api/profiles/[username]/games`)
derive everything from `archived_matches`, `archived_match_players` and the
archived final state; no profile tables were added. Scores use the engine's
`getVictoryPoints` on the archived final core, and length is main-play turns,
matching the replay's "Turn N". The archiver works these out once and stores
them as `summary_json.gameFacts` (`lib/server/profiles/archivedGameFacts.js`),
so a history page never reads `final_state_json`; archives from before that
are read from the replay row for the page's games only. Migration 0011 adds
the indexes for a player's seats and case-insensitive name lookups. Opponents show their current username,
falling back to the archived name. Public data is identity, joined month and
finished games; never email, provider, last seen, chat or live games. The
rating slot (`ratingSlot` prop) is reserved for the leaderboards work and
renders nothing today.

Updated 9 December 2026. Every player account has a public profile and
finished-game history at `/u/<name>`. Lobby cards, archived opponents and
the account menu link to that profile for guests and claimed players alike.
There is no option to hide game history.

Duration: `ArchiveManager` records when play first leaves `preGame` and
`archiveFinishedMatch` stores it as `started_at` and
`summary_json.playStartedAt`. Before this, `started_at` was the match's
creation time, lobby waiting included, so profiles show a duration only
where `playStartedAt` exists; games archived earlier show none. The match
stats sheet's duration (`deriveMatchStats`) reads `started_at` and becomes
play time for new games too.

Game rows are kit `DataList` rows: `rowLabel` makes the replay link an
aria-labelled stretched target beside the opponent cell, so the opponent's
name can be its own profile link, and history uses `groupBy` for month
headings.

On the page kit: both pages use `PageFrame`, `PageHeader`, `PageSection` and
`PageState`, and history pages with `LoadMore autoLoad` (next page on scroll, button as the
keyboard and error path) through the public games API
(the `?page` URL parameter is gone; the filter stays in the URL). The API
pages by keyset: `?cursor=` is the previous page's `nextCursor`, the
(`finished_at`, `id`) of its last game, and `hasMore` comes from reading one
game past the page. A game that finishes while the list is open doesn't
shift later pages, and the count shown is only a label.

Profile URLs are canonical: other casing, and a name the player gave up
that nobody holds now, redirect to the current name (`username_history`).
A forfeit before both players were ready shows "Before the start" with no
score or turns, and the win rate leaves out games without a winner.
"Your profile" and "Your games" are in the account menu for claimed accounts.

Lobby room redesign, "Face-off" (4 Dec 2026). David found the room heavy: a
form of seven settings with a sentence under each, and Start greyed out with
its reason a screen away. Of three directions on the lobbies canvas he chose
Face-off for 1v1; the tidy two-column rule list may suit 3–4 player lobbies,
and preset cards may suit later.
- The room takes its current host’s name. Arrival takes an available seat with Ready off.
  Visitors arriving at a full room can spectate and choose a seat if one opens.
  Seated players can copy the invite link from an empty seat.
- Seat assignment and the colour picker share the same lobby rule. It covers
  the game's clash pairs, base colours less than 0.12 apart in Oklab, and pairs
  that look too similar on the shaded roads and settlements, including Red/Maroon.
  Unavailable colours keep a faded fill and lock. Hover, keyboard focus or a tap
  reveals the player whose seat colour makes that choice unavailable.
- Six illustrated tiles show the rules. The host can edit them. Everyone
  else can hover or focus a tile for its explanation.
- On 6 December David confirmed that Start is the host’s ready confirmation.
  Every guest must ready up against the current rules. Changing a rule clears
  guest readiness. Points to win and discard limit commit on slider release.
- Players and spectators share the last 100 chat and activity entries in a separate panel.
  Enter sends a message. Rule, visibility, seat, colour and readiness changes appear alongside chat.
  A blocked Start explains who the room is waiting for. Only incoming player messages use the chat cue.
- Leave sits in the header for all viewers. A seated host passes the
  room to the remaining player. The last player out closes it.
- After a private game, either participant can reopen this room from results.
  The room keeps its invite, host, colours, chat and rules. A seat is held for
  the other player while someone waits. Readiness and game credentials reset.
  The room keeps the finished match ID until Start creates the next game.
  This lets simultaneous returns share one reset and keeps old results from
  resetting a later round.
- The first kick ends the account’s room and chat access. Reopening the invite offers one deliberate return.
  A second kick bars that account for the lifetime of this lobby.
- When the last guest tab reports departure, anyone
  can take the seat immediately. For six seconds a reload can restore that
  visit if the seat is still free. A second open tab keeps the seat.
  The normal timeout covers devices that disappear without signalling.
- Ready responds optimistically, including rapid reversals. The server checks
  the guest visit and the rule settings before enabling Start for the host.
- David chose preset + Reset. The selected preset stays visible and blue dots
  mark each rule that differs from its default.
- Seat count stays general: two seats get the VS layout, more seats wrap in
  a grid without it.

## 2026-12-03: one page kit for site pages

Lobbies, profiles, game history and leaderboards share `PageFrame`,
`PageHeader`, `PageSection`, `DataList`, `LoadMore`, `PageState` and
`Skeleton` (`app/ui/`). The site header keeps the account control where the
homepage puts it, and page titles sit on the table in the homepage's sky ink.
Lists are ARIA tables on a CSS grid rather than `<table>`, so a whole row can
be a real link with rounded row washes and a whole-row keyboard ring; phones
fold secondary columns into a caption line. The current row uses the inset
wash, because the white `surface-current` wash disappears on the light pane.
Paging is "load more" only. The kit does no fetching; pages own data and
routes.
The site nav lists public sections only (Play, Lobbies; Leaderboard joins
when its page exists) so it reads the same signed in or out; your own profile
and games live in the account menu.

## 2026-12-04: one account control in the site header

Every site page, the homepage included, shows the same `SiteHeader`
(wordmark, public nav, account control). The account state and the sign-in
and profile dialogs moved out of the homepage's play hook into
`useSiteAccount` (`app/_features/account/`), so any page can sign people in.
PageFrame pages mount `SiteAccountControl`, which owns its own state and
refreshes the server render after sign-in or sign-out. The homepage shares one
state between the header and its play buttons, because Play Online and Play a
Friend open the same username dialog. Code that creates a guest on the spot
(joining a lobby) announces it on a window event, `settlehex:account-changed`,
and the header reloads the account, so header and page never disagree. The
homepage's large title and tagline gave way to the shared header with a
visually hidden `h1`; the older logo variants and `SystemTopChrome` were
removed.
## 2026-12-03: post-game SettleGraph analysis is precomputed after archiving

The replay's analysis board reads SettleGraph's view of every decision from
data stored with the archive, not from a per-move server request. David chose
this over on-demand analysis: a whole duel takes about 2.5 seconds, the result
compresses to about 7 KB, and the board stays a front-end feature of the replay.

After a match is archived, the game server queues it
(`server/archive/analysis/createGameAnalysisRunner.js`, one game at a time). A
worker thread rebuilds the native frames, runs the worker's `analyse` mode at
each player decision in its own SettleGraph process, and stores the result in
`archived_match_replays.analysis_json` (migration 0012). Each position records
both its native frame and its notation frame (from the notation exporter's
checkpoints), so compact and legacy replays can both show it. The replay
payload carries it keyed to the frames it shows (`selectReplayAnalysis`).
`SETTLEHEX_POSTGAME_ANALYSIS_ENABLED` is off by default and not yet set in any
deployment. A failed or skipped analysis leaves the archive and replay unchanged.

The replay shows it on the existing board and replay panel, not a separate
analysis board. Compact (notation) replays number board nodes by sorted vertex
name, unlike the game, so the stored analysis carries a node and tile id map
(`notationBoard`, matched by board geometry) and the payload rewrites ids with
it; a compact replay never receives analysis without that map.

## 2026-12-04: one profile editor, an account page on the kit, and a site 404

"Edit profile" (guests) and "Preferences" (signed-in players) opened an
October-era "Pick a username" dialog that still spoke of joining a match; the
play-username step in the sign-in dialog was a second, different editor of the
same data. Both now build on `ProfileFields.jsx`: the round profile avatar as a
live preview, an 8×2 emoji grid, the colours in two rows of six, and a username
field that states the server's rules and shows a broken one inline. Edit profile
shows everything; the quick play-username step keeps emoji and colour behind
the avatar. The signed-in menu item is "Edit profile" too. Save errors stay in
the form instead of raising the page's account banner.

The sign-in dialog puts providers first, then email; saving a guest profile
opens on Create account; errors show inline. `/account` moved onto PageFrame
with the site header and shares one account state with it. It showed a sign-in
form even to signed-in players; it now shows the profile (edit, public profile
link) and the sign-in email (`/api/account/me` returns `email` for non-anonymous
sessions only), offers guests Save your profile, and is a sign-in page when
signed out. Unknown addresses and page errors now get `app/not-found.jsx` and
`app/error.jsx` on the kit instead of Next's defaults.

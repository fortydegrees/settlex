# SettleHex Standard UI Catalog

This is the implementation checklist for the production-faithful Storybook
catalog. Storybook is the living visual/state reference; this file records
ownership, scope, and coverage only.

Browse [the component library](http://localhost:3000/dev/ui/library) in
development or [Start Here](http://localhost:6006/?path=/story/foundations-clarity-guide--start-here)
in Storybook. They share `app/_features/dev/ui/ClarityLibrary.jsx`.
[UI patterns](UI_PATTERNS.md) explains decisions for future features and
the [v1 visual review](V1_VISUAL_REVIEW.md) records the original audit.

## Enforced foundation contract

`DESIGN_SYSTEM.md` describes the current implementation and migration boundary.
`app/ui/theme.cjs` owns complete typography roles and foundation values; Tailwind
emits them for production and Storybook. `globals.css` owns material/interaction
recipes. `TypographyRoles` shows the UI/display split; `TypographyFontInheritance`
checks document-root and portal font parity. Segmented control `Selection` and
`Disabled` stories exercise the selector shared by both email-auth entry points.
Catalog coverage is not exhaustive interaction/accessibility verification.
`pnpm ui:check` rejects new drift and retains exact owned artwork/data/geometry
contracts explained in `UI_STYLE_EXCEPTIONS.md`.

The completion pass adds `Composed Surfaces/Gameplay/Trade And Resource Selection`
with real engine trade rates and bank counts: `MaritimeTrade`, `ForcedDiscard`,
`YearOfPlentyShortBank`, `Monopoly` and `CancelableDiscard`. They check required
selection, payloads and cancellation capability. The existing non-dismissible
discard/dev-card policy is preserved; no generic Dialog dismissal was introduced.
`Live Match Loading` renders the real loading shell and underlay.

`Composed Surfaces/Gameplay/Compact HUD` uses the production cockpit, opponent,
dock and resource controls. `DenseResources`, `DenseResourceCards`, `SparseResourceCards`, `EmptyHandPreRoll`,
`PlayableAndSleepingCards`, `WaitingReadOnly`, `LongOpponentNameAndHiddenResources`,
`OverLimitOpponentAtRest`, `NamedDockAction` and `DesktopQuickTradeKeyboard`
cover their meaningful states, including the inactive opponent's discard-warning rim.
Complete `type-hud-*` roles preserve compact metrics, not generic body sizes.
The component/Foundation examples also consume the same tokens, including
CSS-valued line-height labels, approved home-marker materials and portal fonts.

The account menu's `GuestProfileHint` story covers the guest name and the
separate Log in action. Use the `hint` variant of `Popover` for a short text
hint that opens on hover and can also be opened by click, tap or keyboard.

The account/lobby migration now covers the account menu, identity editor,
match-alert control, search/rescue, friend invite and open room. These production
owners have no remaining tracked findings. New stress stories: identity
`LongUsername`, friend invite `LongNamesAndLink`/`CancelPending`, open room
`NoOpenSeats`. The standalone emoji-browser and friend-invite stories retain
controlled local state so selection and text entry visibly update. See
[the verification record](../VERIFICATION.md) for recorded checks and limits.

The following recovery/postgame/replay slice adds `IdleSubmitting`, `IdleError`,
`UnavailableLongMatchId`, game-over `ReplayPreparing`/`ReplayFailed`, replay
status `ActiveMatch`, and replay panel `MobileChartExpanded`/
`MobileFourPlayersLongNames`. The replay panel harness now uses the existing
`useReplayNavigation` hook and turn helpers, so event/turn/range/chart changes
update the rendered cursor and scores. It remains a fixture, not a live archive.
Result actions, perspective selectors and quiet turn-jump controls consume the
existing shared recipes. Chart axes use the complete `type-chart-tick` role.

The profiles slice replaces the public-profile stories with `SomeoneElse`,
`YourOwn`, `NewPlayerOwn`, `NewPlayerSomeoneElse`, `LongHistoryLabels` and
`Mobile`, and adds `Composed Surfaces/Account & Identity/Game History`
(`FirstPage`, `FilteredToBotsAllShown`, `NoGamesAgainstBots`, `NewPlayerOwn`,
`Mobile`) over fictional fixtures in
`app/_features/profile/fixtures/`.

The public-profile and homepage-metadata slice adds `LongHistoryLabels` and
`LongReleaseNotes`. The latter uses fixture release data; it never edits the
production release announcement. Profiles, top navigation and release details
now use complete roles and token spacing. The homepage disclosure explicitly
owns its 22rem width over Popover's content-sized default. Mode-button internals,
wordmark, account actions and replay-link destinations are unchanged.

The shared-feed migration adds `Composed Surfaces/Gameplay/Game Feeds` with
`LiveChat`, `EmptyChat`, `ReadOnlyChat`, `LongTranscript`, `LogEntries` and
`SelectableReplayLog`. They use the production panels/formatters with local
fixture transport only. Send/clear, disabled composer and click/Enter/Space
selection are exercised in story play functions. The integrated sandbox remains
the verification owner for desktop rail and mobile drawer placement/behavior.

`Composed Surfaces/Gameplay/Feed Availability` includes `DesktopMatchFeed`
for manual resizing and chat on a full table. `DesktopFeedInteractions` checks
the return arrow, scroll position, tooltip, unread indicator and sent and
received message animations. `DesktopMatchConfirmation` checks the flag tooltip,
first-click confirmation, Cancel focus and draft preservation on dismissal.
Under `Composed Surfaces/Gameplay/Meta Rail`,
`DesktopWidthAndCollapse` checks the shared minimum, saved width, reset
and transcript position throughout a collapse.

The live avatar picker in `game/reactions/AvatarReactions.jsx` is shared
with `/dev/sandbox` and `/dev/reactions`. Use the comparison's Opponent
button to check incoming reactions and mutes. Only the comparison varies
the layout and number of options.

The following game-chrome slice adds `Composed Surfaces/Gameplay/Game Chrome`:
`MobileMenu`, `MobileMenuSpectatorOrReplay`, `MobileFeedDrawer`,
`MobileFeedDrawerReadOnly` and `DesktopFeedDock`. They render the production
MobileMatchMenu, MobileMetaDrawer and DesktopMetaDock rather than copied markup.
Menu spies verify close-and-callback behavior; drawer fixtures use local chat
state. Spectator/replay is a menu capability fixture, not a live replay session.
Feed hosts now consume shared panel/pill/tooltip shapes and type roles. Integrated
sandbox checks retain ownership of board coexistence and persisted dock geometry.

`Composed Surfaces/Gameplay/Game Info Dialogs` now catalogs the production
GameSettingsDialog and GameRulesDialog extracted from GameScreen. `SettingsAudioOn`
and `SettingsMuted` toggle local state only; `StandardRules` preserves the observed
sandbox configuration and `CustomRules` stresses a long caller-provided identifier
and disabled rule values. All four check Close/Escape and focus return. Rule
calculation, audio preferences and modal-blocking flags stay with GameScreen.

## Current control-family reference

`Foundations/Keyboard focus/PointerAndKeyboard` exercises the shared input-mode
policy with real fields, buttons and a portalled popover: pointer focus stays
quiet, text editing stays quiet, and Tab restores the visible focus outline.

`Components/Actions/Button/ButtonFamily` compares the real homepage dock,
account trigger, standard form actions and launchable account-entry modal. Use
it with `Foundations` as the current Clarity visual reference, not older bespoke
button snippets. Shared CSS owns the palette; shape follows role: 8px tiles,
14px play/form controls, 22px panels, and fully rounded utility chrome/auth
selector. `Button` exposes the semantic `utility` variant (legacy `pill` alias).

Account Entry includes `EmailOnly`, `SignIn`, `CreateAccount`,
`SaveGuestProfile`, `RankedGuest`, `MissingCredentials`, `EmailSubmitting`,
`ProviderPending` and `ProviderError`. Stories retain production components and
mock only external callbacks. White-on-lime text contrast remains unresolved.

| Domain | Surface | Production owner | Appears in | Valid visible states | Copy owner | Motion/interaction | Viewports | Story | Boundary work |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Foundations | Brand foundations | `app/ui/theme.cjs`, `app/globals.css` | Product-wide | Default; reduced motion; partial display-font fallback | Canonical roles and material recipes | Token samples; portal font parity | Desktop; mobile | Covered | Legacy consumers migrate incrementally |
| Components | Button | `app/ui/Button.js` | Product-wide | Variants; sizes; disabled; sheen; pending (spinner, locked width, keeps colour) | Component children | Hover; press; focus; normal/reduced reviewed | Desktop; mobile reviewed | Covered | None |
| Components | Heavy button | `app/ui/HeavyButton.jsx` | Homepage play dock, turn controls, resource drawer confirm | Enabled; disabled; caller-owned busy and hold states | Component children | Stationary click area with a moving face; hover, press, focus, reduced motion | Desktop and phone | ButtonFamily, Turn Controls, Compact HUD, Resource Action Strip | Callers own action, sound and hold confirmation |
| Components | Icon button | `app/ui/IconButton.js` | Product-wide | Variants; sizes; disabled | `aria-label` at call site | Hover; press; tooltip composition | Both | Covered | None |
| Components | Fields and selectors | `app/ui/Input.js`, `Select.js`, `SwatchPicker.js`, `Slider.jsx` | Account, setup and lobby rules | Empty; populated; disabled; selected | Call site | Focus; selection; normal/reduced reviewed | Desktop; mobile reviewed | Covered | None |
| Components | Feedback | `app/ui/Banner.js`, `Panel.js`, `InlineNotice.jsx`, `PendingLabel.jsx` | Status, recovery and waiting | Banners, inline alerts, polite status, steady pending labels | Props | Fold with actions or crossfade in place | Both | Covered | See ChatSendFailure, ChatRetry, LobbyReturnFailure and PendingKeepsWidth |
| Components | Overlays | `app/ui/Dialog.js`, `AlertDialog.js`, `Popover.js`, `MetaDisclosure.js`, `Tooltip.js` | Product-wide | Open; closed; confirm; destructive | Props | Dialog, AlertDialog, and Popover open/close/focus reviewed in normal and reduced motion | Both | Covered | None |
| Account & Identity | Account entry | `app/_features/account/AccountEntryModal.js` (exports `AccountAuthForm`, also used by `/account`), `PasswordlessForm.jsx` | Homepage/account entry | Ranked login with email codes, passwordless feedback and password fallback (log in, email only, save guest profile, create account, provider error or pending, missing credentials and email submitting) | Component and `ProfileFields.jsx` | Dialog transition, form validation, submit pending, inline errors | Both | Covered | Providers first, then email. Google and Discord use `ProviderIcon` |
| Account & Identity | Edit profile | `app/_features/account/IdentityModal.js` on `ProfileFields.jsx` (`ProfileAppearance`, `UsernameField`, `getUsernameProblem`, `InlineFormError`) | Signup, signed-in profile editor and `/account` | Existing and new profiles, ranked signup, emoji browsing and search, colour, name validation, saving and mobile | Component and identity helpers | Dialog; live avatar preview; picker selection; inline validation; save pending | Both | Covered | `AvatarEmojiPicker.jsx` loads `emojiData.json` when All emoji opens |
| Account & Identity | Account menu | `app/_features/home/SystemAccountMenu.js`, wired as `SiteAccountMenu` / `SiteAccountControl` in `app/_features/account/SiteAccountMenu.jsx` | Site header on the homepage and every PageFrame page | Signed out; guest; claimed; loading placeholder; alert states; pending; error (Site Account Control stories) | Component and match-alert helper | Popover open/close; normal/reduced reviewed | 1440×900; 390×844 reviewed | Covered | None |
| Account & Identity | Account page | `app/_features/account/AccountPageView.js` | `/account` | Signed out; loading; guest; signed in (email); long username; guest save starts on Create account; missing credentials; phone | `AccountPageView.js` | Auth mode; form validation; submit pending; sign-out pending | Both | Covered | On PageFrame with the site header; `AccountPageClient.js` shares one `useSiteAccount` state with the header control; the sign-in email comes from `/api/account/me` |
| Site pages | Page kit: frame, header, section, list, states, load more | `app/ui/PageFrame.jsx`, `DataList.jsx`, `PageState.jsx`, `pageKit.js` | Upcoming lobbies, profiles, history and leaderboards; `/dev/page-kit` | Content; loading skeleton; empty; error with retry; signed out; load more pending/failed/complete; current row; row actions; phone meta columns | Calling page (kit presets are generic) | Live row arrival and exit; row hover/press wash; keyboard ring on whole row; Wait on retry and load more; nav current pill | 1440×900; 375/390×844 reviewed | Covered | Pages own data, routes and account wiring; the kit has no fetching |
| Site pages | Not found and page error | `app/not-found.jsx`, `app/error.jsx`, `app/global-error.jsx` on `app/_features/site/SiteStatusPage.jsx` | Any unknown address; any page that throws | Not found; page error; phone | `MissingTile` for the 404 and `PageState` for errors | Retry; links home | Both | Covered (Composed Surfaces/Site Pages/Status Pages) | `global-error` has no providers, so no account control |
| Account & Identity | Public profile and game history | `app/_features/profile/PublicProfileView.jsx`, `GameHistoryView.jsx` | `/u/[username]`, `/u/[username]/games` | Someone else's; your own; new player; filtered; no games in filter; load more; mobile | View components on the page kit (`PageFrame`, `PageHeader`, `PageSection`, `DataList` with `rowLabel` and month `groupBy`, `PageState`, `LoadMore`) | Row opens the replay, opponent name opens their profile; load more pending/failed | Both | Covered | `page-content.js` files own lookup and `notFound`; `GameHistoryList.jsx` loads older games from `/api/profiles/[username]/games` |
| Lobby & Matchmaking | Homepage title chrome and game-mode dock | `app/_features/home/HomeTitleChrome.js` | Homepage | Shared site header (`SiteHeader`) with status slot, hints for visitors and guests, compact labels for signed-in players, pending actions, release notes and mobile layouts | Component constants and release info | Link hover; account popover; release disclosure; mode selection; pending feedback | Both | Covered | `HomeTableClient.js` retains board, auth, matchmaking, and navigation ownership |
| Lobby & Matchmaking | Search/rescue modal | `app/_features/home/SearchingModal.js` | Homepage matchmaking | Finding table; alert rescue available; match found | Component and `matchmakingRescue.js` | Local rescue disclosure; cancel; alert action; normal/reduced reviewed | 1440×900; 390×844 reviewed | Covered | `HomeTableClient.js` owns matchmaking actions and match-alert adapter |
| Lobby & Matchmaking | Lobby room and browser | `app/_features/matches/lobby/LobbyRoom.jsx`, `LobbyFaceOff.jsx`, `LobbyRuleTiles.jsx`, `LobbyRuleArt.jsx`, `LobbyBrowser.jsx`, `CopyInviteButton.jsx` | `/lobby/:id`; `/lobbies` | Host waiting (private, public); host changing a rule (popover); host custom rules; waiting for ready; ready to start; guest not ready/ready; guest while starting; guest became host; invited visitor; public visitor; visitor of a full lobby; closed, start error, failed creation, leave, repeat removal confirmation, removal notices, browser with lists, empty browser; browser loading; browser failed (on the page kit: `PageFrame`, `DataList`, `PageState`) | Component and `lobbyPresentation` model over `presentLobby` | Copy invite link; auto-seat on arrival or spectate when full; preset + Reset; rule tiles (host edits, others read); points and discard sliders; player and spectator chat with shared room activity; colour; ready; start; leave/hand over; remove opponent; rejoin once; create; join/watch from list | Both | Stories | `useLobbyRoom` owns polling and lobby requests; `LobbyRoomClient` owns identity and navigation |
| Lobby & Matchmaking | Open match room | `app/_features/matches/room/OpenMatchRoom.js` | Non-challenge lobby route | Open seats; no open seats; loading; join pending; error | Component and match helpers | Join; refresh; spectate | Both | Covered | `MatchPageClient.js` retains requests, credentials, polling, navigation, and board mounting; full/spectating transitions directly to the excluded board client |
| Alerts & Recovery | Match-alert control | `app/_features/matches/alerts/MatchAlertControl.js` | Account menu/search rescue | Off; active; paused; blocked; unsupported; install required; pending; error | `matchAlertState.js` | Pending/error action feedback reviewed in normal and reduced motion | Both | Covered | None |
| Alerts & Recovery | Match-alert dialog | `app/_features/matches/alerts/MatchAlertDialog.js` | Alert deep link | Checking, confirm with optional occupied-seat avatar, bot-game handoff, stale, error | `getMatchAlertDialogCopy` | Dialog/action transition | Both | Covered | Provider resolves and joins through production lifecycle helpers; stories stay provider-free |
| Alerts & Recovery | Recovery surfaces | `StatusBanner`, `HomeErrorBanner`, `GlobalReconnectBanner`, `IdlePromptModal`, `ResignConfirmDialog` | Homepage and match lifecycle | Neutral and danger status; lone lobby-error Dismiss; reconnect recipe; idle; resign confirm; unavailable match | Production components and `getReconnectStatusBannerProps` | Banner/dialog; flat sole Dismiss and paired ghost Dismiss | Both | Covered | `GlobalReconnectBanner` retains storage/router ownership; `LiveMatchLoadingShell` remains in the board boundary |
| Alerts & Recovery | Match availability and interrupted-duel recovery | `app/g/[matchID]/UnavailableMatchPage.jsx`, `app/_features/matches/room/InterruptedDuelRecovery.js` | Unavailable game and interrupted duel routes | Generic unavailable game (combined cancelled/expired/removed copy); interrupted duel; recovery pending; recovery error | Route-local components and match helpers | Return; retry/look again; pending feedback | Both | Covered | `MatchPageClient.js` retains eligibility, leave request, `MATCH_FOUND`, storage cleanup, and redirects |
| Postgame & Replay | Game over | `app/_features/game/dialogs/GameOverModal.js` | Completed match | Winner; loser; finished human alert resume; archived/replay actions; pending; mobile | `gameScreenDisplayModel.js` and component | Dialog/actions | 390×844 mobile composition reviewed | Covered | Live and archived callers retain lifecycle ownership |
| Postgame & Replay | Postgame summary | `app/_features/game/dialogs/PostgameOverlay.js` | Completed match | Ranked scoreboard; summary rows; final scores unavailable; mobile | `gameScreenDisplayModel.js` and component | Replay; close | Both | Covered | None |
| Postgame & Replay | Replay controls | `app/_features/replay/components/ReplayStepControls.jsx` | Replay | Start; middle; end; compact mobile state | Component | Button, range, and keyboard interaction | Both | Covered | None |
| Postgame & Replay | Replay status | `app/_features/replay/components/ReplayStatusPage.jsx` | Replay loading/error | Preparing/polling; invalid | Component | Polling; retry; return to game/lobby | Both | Covered | None |
| Postgame & Replay | Replay score chart | `app/_features/replay/components/ReplayScoreChart.jsx` | Replay panel | Multi-player; selected event; keyboard seek | Timeline helpers/component | Hover; click; keyboard seek | Both | Covered | None |
| Postgame & Replay | Replay panel | `app/_features/replay/components/ReplayPanel.jsx` | Replay | Desktop open and collapsed, phone tray, hand visibility and Match stats footer | Component | Rail and drawer transitions, chart collapse, focus after stats, reduced motion | 1440×900 desktop; 390×844 mobile reviewed | Covered | Desktop rail and mobile drawer are deliberate breakpoint-specific variants |
| Gameplay | Log and Chat feed contents | `FeedPanel.jsx`, `ChatPanel.jsx`, `GameLogPanel.js`, `GameLogIcon.jsx`, `FeedTokenRow.jsx` | Live game and replay | Empty; writable; read-only; long transcript; mixed log tokens; selectable replay entries; Beats (event icon, grouped consequences, table talk after the beat, timed out tag); replay beat highlight; result card with resignation | Production chat/log formatters and `gameLogGroups.js` | Local send/clear, manual scroll/send-resume, keyboard selection | 1440×900; 375/390/430px phones | Covered | LeftMetaRail/MobileMetaDrawer remain bespoke; no live transport or complete gameplay-state verification |
| Gameplay | Settings and rules dialogs | `app/_features/game/dialogs/GameInfoDialogs.js` | GameScreen desktop utilities and phone menu | Audio on or muted, This match and How to play tabs | Caller-owned state and rules shared with the public guide in `app/_features/game/HowToPlay.jsx` | Local toggle, tab selection, Close/Escape and focus return | 1440×900; 390×844; custom rules 320×568 | Covered | Actual audio persistence and game-rule calculation unchanged; no live-match test |
| Gameplay | Discard and dev-card resource dialog | `TradeDiscardModal.js` | Standalone resource-dialog stories. The live HUD uses the resource action strip | Empty/valid selection; bank shortage; cancellable/forced | Component and engine rate/availability helpers | Real selection/payload story checks | Desktop; 320/375/390px phones | Covered | Existing dismissal policy retained; server validation still authoritative |
| Gameplay | Resource action strip | `ResourceActionStrip.jsx`, `useTradeDrawer.js`, `PlayerActionContainer.js`, `MobilePlayerCockpit.js` | Discard, Year of Plenty, Monopoly and bank or port trades on phone, tablet and desktop | Choosing, full, waiting, timeout, reconnect, large hand; trade open, from a hand card, ready, two trades, two kinds, take back, empty bank, pending, traded | HUD draft and server moves; `tradeSelection.js` trade model | Tap or keyboard selection and return, resize during discard, repeated bank picks, opponent presence; trade give/pick/replace, Enter confirm, Escape close, refused or lost result (stories `composed-surfaces-gameplay-resource-action-strip--trade-*`) | Phone, tablet and desktop HUDs | Covered | Trade, Year of Plenty and Monopoly share the light glass, resource tiles and confirm button. All four use the same glass finish for resource icons. Forced discard uses a rose drawer. Its filled slots brighten in place and reveal the remove control on hover. Game settings saves Resource display in the browser. Icons is the default. Cards applies to the hand, all four drawers, visible resource flights, log resources and rules costs. The shared drawer slides behind the hand before the dock returns. Board taps and Escape dismiss editable trades. Server validation of trades remains authoritative |
| Postgame & Replay | Result card and postgame actions | `MatchResultCard.jsx`, `PostgameResultsButton.jsx` | Finished matches and replay | Winner, opponent, spectator, resignation, three seats, archive retry, ranked queue, original lobby and bot picker. The live card offers Back home. Archives keep Exit on the toolbar | `GameScreen` and `PostgameGameBoard` | Dismissal, camera and cursor preservation, keyboard focus | Desktop and phone, including compact standings and score sources | Covered | Live Finish covers the opening fade, stats shortcuts, paused alerts, delayed lobby return and saved results with and without a lobby |
| Postgame & Replay | Match stats | `MatchStatsSheet.jsx`, `deriveMatchStats.js` | Finished match and archive | Duel, four seats, loading, retry, full scroll, close to replay | Archive frames and replay timeline | Live Finish / ResultToStats checks the transition, dismissal to replay and arrow keys. DiceDetails covers hover and keyboard. Moments and card purchases open their replay events | Desktop and phone | Covered | Older archives can have unknown figures |
| Gameplay | Compact HUD | `MobilePlayerCockpit.js`, `PlayerActionContainer.js`, `OpponentPlayerBox.js`, `TurnControlCluster.jsx` | Live screen and read-only views | Dense/empty hand; pre-roll/waiting; playable cards; hidden opponent hand | Production model/components | Named dock keyboard action; quick-trade; existing hold/command tests | Desktop; 375/390px phones | Covered | Geometry/animation anchors remain component-owned |
| Alerts & Recovery | Live match loading | `LiveMatchLoadingShell.js` | Live board loading boundary | Loading/synchronizing with board underlay | Production component | Passive state | Desktop; phone | Covered | Transport remains outside Storybook |

## Clarity visual-system pass — 2026-09-22

This isolated branch applies shared Clarity recipes through the production owners
above, not a parallel mockup component library. The wordmark is provisional and
does not define UI type or control shapes. Exact sampled states, verification
limits and integration boundaries are retained in the private migration record.
See [the verification record](../VERIFICATION.md) for the retained public evidence.

New review states include homepage `ClarityIdle`, `ClarityThreeModesIdle` and
`ClarityBot006Starting`; account menu `ClarityLongNameRecovery`; account/public profile
`LongUsername`; search/rescue `RescueError`; open room `LongNamesAndServer`;
game over `DenseResumeError`; and postgame summary `LongPlayerNames`.
Account entry also has `LongUsername` for maximum-length primary-action wrapping.

The shared foundations story demonstrates pane/HUD/inset materials and actual
spacing/radius tokens. Existing standard controls supply the interaction owners.
Desktop/mobile screenshots and reduced-motion/transparency checks support this
pass; historical coverage below is not automatically a fresh test of every state.
No live auth, matchmaking, push subscription or production deployment was tested.

## Motion and viewport review — 2026-07-29

- Overlay motion was reviewed in `components-overlays--account-dialog-motion`,
  `components-overlays--leave-table-confirmation`, and
  `components-overlays--account-popover-motion`. Dialog and AlertDialog now
  retain their Base UI ending state for the shared exit animation; all three
  overlays restore trigger focus and close immediately under reduced motion.
- Button hover, press, keyboard focus, disabled, and shimmer states were
  reviewed in `components-actions-button--playground`,
  `components-actions-button--production-variants`, and
  `components-actions-button--disabled-and-sheen`. Input and Select focus,
  value changes, disabled presentation, and reduced motion were reviewed in
  the fields-and-selectors stories.
- Dense/error/pending compositions were reviewed in
  `product-patterns-account-identity-account-menu--guest-resume-failed`,
  `product-patterns-account-identity-account-menu--alert-action-pending`, and
  `composed-surfaces-lobby-matchmaking-search-rescue--alert-rescue-available`.
  The account and rescue compositions fit at both 1440×900 and 390×844 without
  horizontal overflow.
- Postgame composition was reviewed in
  `composed-surfaces-postgame-replay-game-over--mobile` at 390×844.
  Replay was reviewed in
  `composed-surfaces-postgame-replay-replay-panel--desktop-panel-open` at
  1440×900 and
  `composed-surfaces-postgame-replay-replay-panel--mobile-drawer-open` at
  390×844. Replay uses the rail from 1200px and the tray below it
  (`REPLAY_RAIL_MIN_WIDTH`). The live game has its own 640px boundary.
  The tray remains scrollable when its chart extends beyond the visible body.

Notation archive stories in `app/_features/replay/ArchivedNotation.stories.jsx` exercise compact complete records, middle/terminal positions and a setup prefix through the production replay client and board. They complement the replay panel stories; private recording import remains separate.

## Page kit (3 December 2026)

`Product Patterns/Page Kit` renders three sample pages built only from the kit
(game history, leaderboard, open lobbies) with fixture data from
`app/_features/dev/page-kit/`. Stories: `HistoryPage`, `HistoryPhone`,
`HistoryLoading`, `HistoryEmpty`, `HistoryError`, `HistorySignedOut`,
`LoadMorePending`, `LoadMoreFailed`, `LeaderboardWithCurrentPlayer`,
`LeaderboardPhone`, `LobbiesWithRowActions`, `LobbiesPhone`, `LobbiesLoading`
and `Parts` (each part alone, including `Skeleton` and the three page states).
Play functions check row links, the current nav item, the busy table, the
retry action and the single current row. The dev route
`/dev/page-kit/{history|leaderboard|lobbies}?state={content|loading|empty|error|signedOut}`
composes the same samples with a floating state switcher. Usage rules live in
`DESIGN_SYSTEM.md` under "Site pages". `pageKit.test.js` and
`pageKitComponents.test.js` cover column layout, progress copy, nav matching
and the rendered contracts.


## Shared interaction owners

The cleaned production owners below retain the shared quick, connected, lightly
tactile family. The stories exercise real components. Their presence records
coverage, while runtime qualification remains specific to the checked candidate,
viewport, viewer and interaction. Historical preview harnesses are excluded.

| Owner | Production consumers | Named Storybook contract |
| --- | --- | --- |
| `app/ui/theme.cjs`, globals recipes | Shared feedback, reveal, resize, update and reduced motion | Components/Motion/Shared owners/Interaction contract |
| `RouteFilterSection`, `RouteFilterError` | URL-backed history and leaderboard filters with immediate selection and recoverable loading failures | `/dev/leaderboard?preset=populated` and `?preset=filter-failure` |
| `Switch`, `SegmentedControl` | Replay perspective/reveal; account choices | Replay Panel desktop/phone; Account Entry |
| `Disclosure` | Replay whole-panel and chart collapse | Replay Panel/DesktopResizeAndChart; close-from-inside focus |
| `Presence` | Banners (`show` on `Banner`/`StatusBanner`), sign-in and match-alert errors, replay-preparing note, turn status strip, seat warning pill | Feedback/Banner; Lobby & Matchmaking/Search & Rescue; Gameplay/Turn Controls |
| `ResizeRegion`, `observeElementSize` | Account forms, local/opponent inventories, mobile tray/card button | Motion Review/Production pilot/ResourceBar and OpponentInventory; Compact HUD/LastCardRemoval |
| `SelectableRow` | Replay log current-position action | Components/Selectable Row/InteractionContract; Game Feeds/SelectableReplayLog |
| `Tabs` | Mobile feed panel navigation | Game Chrome/SharedFeedTabInteraction; SharedChoiceOwners and RTL |
| `ToggleButton`, `SwatchPicker` | Cockpit Log/Chat and identity colours | Compact HUD/SharedFeedControls; Fields/SharedSwatchInteraction |
| `LazyDialog`, `Dialog`, `AlertDialog` | Account/identity, resign, trade/dev/discard, results/summary, idle and alerts | Lazy dialog lifecycle, Trade And Resource Selection/CloseAndReset, Match Alert Dialog/DismissalLifecycle, Feed Availability/DesktopMatchConfirmation |
| `FocusModality`, `focusInputMode` | Document and portalled pointer/keyboard focus | Shared focus modality stories and behavioral test |
| `FeedPanel`, `feedArrival`, `FeedPanelScrollState` | Quiet history/replay, single live arrivals and manual reading | Game Feeds/SharedMotionUpdates and SendingResumesScrolling; Game Chrome/SharedMotionDock |

Keep lifecycle owners mounted while changing open; put disposable form state
inside popup presence. Current card identities and commands must update/remove
immediately even while geometry or exit transitions run. Forced dismissal rules
remain feature-owned. The replay chart shows the full available score history,
with one labelled seek slider and current-event legend/cursor values. Read-only
chat omits the composer. Quiet feeds do not follow the tail; seeking may bring the
current row into view. Turn headings are non-selectable boundaries; transcript
text can be copied without seeking.

Use integrated sandbox/replay routes for gameplay state, privacy and board
coexistence. Check normal/reduced motion, desktop/phone, reversal, zero/nonzero
content, focus return and caller reset. Vaul gestures, simultaneous-event
highlight design, unresolved trade/game-over composition, cross-browser and
performance claims require their own evidence.

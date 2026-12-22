# Enforced Clarity foundations

The contract is global. Production and developer-tool chrome share these
foundations; board/card artwork, identity colours and coordinate geometry retain
explicit owned contracts in `UI_STYLE_EXCEPTIONS.md`. A passing policy check means
**no new tracked styling drift**, not exhaustive visual/accessibility conformance.

See the [component library and pattern decisions](UI_PATTERNS.md) for working examples, feedback placement and copy guidance.

## Product intent and authority

SettleHex is a playable strategy game with a bright blue atmosphere, light glass,
confident colour and purposeful, responsive feedback. The board/table leads;
account, lobby and replay controls support play. Preserve the modern, smooth
Clarity direction, player-colour identity and distinctive game artwork. Do not
substitute a neutral SaaS skin, dark theme, or wood/paper material.

This document owns the current foundation contract. `UI_CONTEXT.md`
routes work; `UI_CATALOG.md` and production stories identify owners and
states. The old `settlehex-design/SKILL.md` is a compatibility pointer, not a parallel
source of styling recipes. Historical specs and verification reports describe
what was done then. Newer explicit user decisions supersede them.

The game screen is a reference for game feel, not an instruction to preserve
unfinished controls. Sharing tokens or appearing in Storybook does not establish
that trade/discard, game-over or any other flow has had its composition designed.

Light controls are the starting family for neutral utilities such as replay
reveal. Choose ink for the actual surface: light homepage copy over blue and
readable darker ink inside light panels are separate roles. Never infer a global
all-white or all-dark text rule. Emphasis, shadow and motion follow the control's
job; similar jobs should share an owner rather than copy classes.

Current transcript items use a quiet translucent-white `surface-current` wash
with existing small corners, unchanged text/player colours and no enclosing
border, left stripe or raised shadow. The replay log adopts this through shared
`SelectableRow`. Keep keyboard focus independently visible; winner
colours and selected-control elevation are separate treatments. A phase label
sits between rules. In the log the gold accent belongs to the trophy. The
win row takes the same selection wash as every other event. The white seat
uses a warmer grey for feed text, retaining ivory pieces and avatars.

Focus outlines appear during keyboard navigation, not pointer interaction.
`FocusModality` mounts once in the app root and Storybook preview and tracks
input on the document so portalled controls inherit the same policy. Mouse,
touch and pen presses hide the shared outline without blurring the control;
Tab/Shift+Tab and control-navigation keys restore it. Typing or moving the caret
in a clicked text field does not restore the outline. Existing `:focus-visible`
rules remain the fallback before the owner mounts. Keep the input-mode behaviour
shared rather than adding per-control blur handlers or removing keyboard focus.

## Interaction grammar (locked 3 December 2026)

Use these verbs for each visible change, including details inside a component.
For example, a popover owns the menu opening and closing. Its trigger, a badge
on that trigger and the rows inside still need their own feedback. Use shared
timings throughout feature code. Values marked *target* are approved defaults
that some controls still need to adopt.
Check adoption in the [actual interaction](TESTING.md#visible-transitions).

| Verb | Feel | Spec |
| --- | --- | --- |
| Hover | Brightens and lifts slightly | Movement settles in 140ms. Colour and opacity fade evenly over 190ms. Buttons rise 1px. Rows use a 55% wash with a shorter 120ms entry and a 240ms trail. |
| Press | Sinks quickly, springs back | 90ms press easing (*target*). Buttons down 2px; tabs, segments, toggles scale .97; flat buttons dip 1px |
| Focus | Ring only when navigating by keyboard | `FocusModality`; a ring after a mouse click or tap is a bug. Styling unchanged |
| Select | Marker slides to the choice | 190ms. Switch thumb overshoots slightly and stretches while held (*target*) |
| Open | Rises in and settles | 220ms: fade, 6px rise, .985 → 1; backdrop 140ms |
| Close | Leaves faster than it came | 160ms accelerating exit. Anything that appears and disappears without Base UI uses `Presence` (`app/ui/Presence.js`): `Banner`/`StatusBanner` take `show`, and `collapse` folds in-flow messages so nothing below jumps |
| Reshape | One surface changes shape | 240ms; content fades in late and out early |
| Arrive | New item settles in once | 180ms fade and 3px rise; history and bulk loads stay still. Controls that swap in place use `settlehex-ui-motion-arrive` |
| Update | A value changes with one brief cue | 180ms; gain/loss tints fade back |
| Wait | Busy but steady | Spinner in place, width locked, no layout jump. `Button` takes `pending` and `pendingLabel`: both labels share one grid cell so the width holds, the button is disabled and `aria-busy`, and it keeps its colour (busy is not unavailable). Where a focused button can go pending without being pressed (Load more under auto-load), `pendingFocusable` keeps it focusable and inert (`aria-disabled`) so keyboard focus stays put. Status text uses the shared `settlehex-ui-spinner`. Pending labels end in “…” |

### Applying motion inside a feature

- Start with the complete control. A bare button variant or focus ring leaves
  out the base button feedback. On a custom target, pair the hover treatment
  with `settlehex-ui-motion-feedback` on the element whose colour or opacity
  changes. Transitions on a parent don't cover properties changed separately
  on a child or pseudo-element. For a bespoke rule use
  `var(--settlehex-ui-motion-fade)` after each colour, shadow, opacity or filter
  property. It includes duration and easing. Use the settling curve for movement.
  Keep the line or shadow drawn at both ends so its colour can interpolate.
- Keep the owner mounted for both directions. Pass `show` to a banner or use
  `<InlineNotice>{error}</InlineNotice>` for a short message. Clear the message
  to close it. The default role is `alert`. Use `role="status"` for polite updates.
  Place spacing on the notice and recovery controls in `actions` so they fold
  together inside `Presence`. A gap on the parent still jumps at mount or removal.
  `PendingLabel` holds space for both labels when a control or filter heading
  changes to a spinner. Route changes can replace the entire filter section.
  Use `open` on shared overlays and the shared arrival cue for a one-way insert.
- On a redesign, exercise the old interaction first. Preserve useful feedback
  through scrolling, resizing and interrupted input. Check that a subtle
  highlight remains perceptible at normal speed and an arrival is still fading
  when it enters the visible area.
- Apply input, focus, permission and game state changes immediately. Keep
  private or invalidated content out of retained exits. Preserve quiet history,
  direct dragging and reduced motion.

### Controls that contact the server

A click should visibly acknowledge the player's intent on the next paint. Choose
the feedback that matches the action and keep the server authoritative.
Opening, joining and leaving a lobby should feel like navigation. Paint the
destination with known information and enable seat-dependent actions when the
server confirms them. A background request alone needs no spinner.
Use `useTableNavigation` when the destination can render and check its own
data. It keeps the screen mounted as the URL changes, so a click on the
destination during navigation still counts exactly once.

Reserve spinners for waits the player expects, such as account creation,
setting up a bot game or finding an opponent. For ranked search, keep **Ranked
1v1** as the label and swap its icon for a spinner for the whole search.
Put phase changes such as **Match found** in the dialog. Stop the search
indicator as soon as the player cancels.

| Interaction | Reuse | What a slow or failed response should do |
| --- | --- | --- |
| URL-backed result filter | `RouteFilterSection` with `RouteFilterError` at the data loader | Select immediately, keep further choices available, mark old rows busy, and restore the previous URL on failure. |
| Reversible seat choice | `createLobbySeatChanges` for Ready and colour | Preview the player's own choice. Preserve their last edit through a delayed reply. Verify the seat, rules and edit version before retrying. |
| Append a chat message | `createLobbyChatOutbox` | Show the outgoing row immediately. Match the stream and the reply by request ID. Retry the original send while the server can deduplicate it. |
| Navigation with a background write | `TableNavigationProvider`, `departLobby` and the destination's status slot | Show the destination immediately. Keep enough identity to verify the departure and offer recovery after navigation. |
| An outcome only the server can decide | `Button` with `pending` on the clicked action | Acknowledge the click in place, guard competing actions, then proceed when the server confirms the result. |

Button weights follow the job, not the colour:

- **Heavy**: the action that starts or advances play (homepage play buttons,
  End turn, phone Roll Dice, and resource drawer confirm). Use `HeavyButton`
  (`app/ui/HeavyButton.jsx`). Its native button stays still while the face
  lifts 2px with a subtle spring and presses 2px down. The click area covers
  the face and its edge throughout the motion. Use `faceClassName` for the
  button's material and set `--heavy-highlight`, `--heavy-edge` and
  `--heavy-shadow` for its depth colours. The phone End turn hold sets
  `data-pressed="true"` on the button to keep the face down during capture.
  At most one heavy zone per screen. Heavy buttons with a press sound
  use `usePressSound` (`app/ui/pressSounds.js`): a random press sample on
  pointer or key down, a random release sample when it lets go, slight pitch
  variation, silent when audio is muted. End turn uses `low-thumps`; the
  homepage play buttons use the lighter `hi75-soft`. Solid and quiet buttons
  stay silent.
- **Solid**: commits a choice in a form or dialog (`Button` primary/secondary).
  Thin edge, 1px lift, 2px press.
- **Quiet**: tools and chrome (utility, ghost, subtle, `IconButton`,
  `GlassPillButton`, game utilities). No edge; brightens, dips slightly.
- **Text links** use `settlehex-ui-link` in `app/globals.css`. The underline
  and ink fade together in both directions with the shared fade token.
  A press dips 1px. Links that are always underlined add
  `settlehex-ui-link-underlined` (a soft underline that firms up on hover).
  Callers own colour and need a non-inline display for the dip.
- **Changing numbers** (counts, badges, steppers, totals) use `AnimatedCount`
  (`app/_features/game/cards/AnimatedCount.jsx`) for the Update cue. Ticking
  timers do not: a cue every second is noise. A label that swaps in place
  (Copy → Copied) stacks every label in one grid cell so the width holds.

Excluded: game-moment choreography (dice, card flights, confetti, robber,
awards) and Vaul drawer gestures, which follow the finger and use Reshape or
Close timing on release. Reduced motion keeps every state and drops movement,
scale and delay. The phone transcript replaces automatic drawer travel with
a 120ms opacity cue in both directions. Direct dragging remains available.
Use **Motion** in the [component library](UI_PATTERNS.md) for working examples.

## Site pages: the page kit (3 December 2026)

Standalone site pages (lobbies, profiles, game history, leaderboards) are built
from one kit so they read as one product. Pages own their data and copy; the
kit owns frame, material, row feel and page states.

```jsx
<PageFrame currentPath="/history" account={<SystemAccountMenu … />}>
  <PageHeader eyebrow="Your games" title="Game history" description="…" />
  <PageSection title="Finished games" actions={<SegmentedControl … />} flush>
    <DataList label="Finished games" columns={columns} rows={rows}
      rowHref={(row) => `/g/${row.id}`} loading={loading}
      empty={<PageState title="No finished games yet" />} />
    <LoadMore shown={rows.length} total={total} pending={pending} onLoadMore={next} />
  </PageSection>
</PageFrame>
```

- **Frame** (`app/ui/PageFrame.jsx`): the table background, a site header with
  the wordmark (links home), section navigation and the account slot in the
  homepage's top-right position. The nav lists available public sections (Play,
  Lobbies and Leaderboard), the same signed in or out. Personal pages such as
  your profile and your games go in the account menu. The nav is a second scrolling
  row below 768px.
  Content is one centred column: `width` `narrow` (672px, forms), `default`
  (1024px, lists) or `wide` (1280px); gutters 12px phone, 24px from 640px;
  sections 24px apart. Includes a skip link. Overlay `StatusBanner`s (such as
  the global rejoin banner) portal into a status slot under the header on kit
  pages, so they push the page down instead of covering the header.
- **Title** (`PageHeader`): on the table in the homepage's sky ink
  (`settlehex-ui-sky-ink`), `type-page` title, optional eyebrow, description,
  `back` link and actions. Page-level actions are solid; at most one heavy zone
  per screen still applies.
  Use `PageBack` above a detail panel for the same top-left return position.
  Supply `href` for a link or `onClick` for a button when leaving changes state.
  The lobby reserves “Leave lobby” for a player with a seat.
- **Sections** (`PageSection`): the light pane with an `h2`, optional
  description and actions. `flush` lets a `DataList` run to the inner edge so
  row washes line up with the heading.
- **Lists** (`app/ui/DataList.jsx`): ARIA table semantics on a CSS grid. Each
  row can be a real link (`rowHref`) or action (`onRowActivate`) through a
  stretched target in the primary cell, so new-tab, keyboard and screen-reader
  behaviour come from the link itself; other controls in a row stay clickable.
  Rows use the transcript-row family: white wash on hover (in 120ms, out
  240ms), press wash, keyboard ring around the whole row. `currentKey` marks
  the player’s own record with a quiet blue wash. `currentTag` puts “You” or
  “Your lobby” beside the name for screen readers. Numeric columns align end with
  tabular figures. On phones each non-primary column stays a cell
  (`phone: "show"`), folds into a caption line under the primary cell
  (`"meta"`, optional `metaRender`) or drops (`"hide"`).
  When the primary cell holds its own links (an opponent's profile), pass
  `rowLabel(row)`: the row link becomes an empty, labelled target beside the
  content instead of wrapping it. `groupBy(row)` with `groupLabel(key, rows)`
  adds heading rows for runs of sorted rows (months in game history) inside
  one table, without repeating the column header. Leave counts out of paged
  group labels: Load more can split a group. A primary column's `lead(row)`
  (an avatar) sits before its content, so on phones the caption line starts
  under the name, not under the avatar.
  Use `DataList live` for a flat list whose membership changes while the player
  watches. Give each record a stable key. The first paint is settled. Later
  additions open space and removals become inert immediately while their space
  closes. Repeated refreshes keep the same rows mounted. Test a removal from
  the middle and the last row disappearing, including with reduced motion.
- **States** (`app/ui/PageState.jsx`): `PageState` replaces a section's content
  when there is nothing to show: `empty`, `error` (announced; `onRetry` gives a
  Try again that waits in place) and `signedOut` (`onSignIn`). If older content
  is still on screen, show the error as a `Banner` instead. `DataList loading`
  draws skeleton rows in the real column grid (`aria-busy`); `Skeleton` covers
  custom layouts. Skeletons pulse slowly and stay still with reduced motion.
  Its title is an h3 for a titled section; pass `headingLevel={2}` when it sits
  straight under the page's h1, and `headingLevel={1}` when the state is the
  whole page. Use `notFound` for a missing record. The site 404 uses
  `SiteStatusPage` with the missing tile illustration on the table.
  `app/error.jsx` uses the `error` state with retry.
- **More** (`LoadMore`): progress copy and a solid Load more that waits in
  place; appended rows stay still (bulk loads do not Arrive). With `error` it
  becomes Try again with the message beside it. No numbered pagination.
  `autoLoad` also loads the next page when the list's foot scrolls within a
  screen of view, one page at a time and never after an error; the button
  stays as the keyboard and fallback path. A page is asked for once per list
  size, so a load that adds nothing does not repeat. The button stays
  focusable while it waits, and when the last page removes it, focus moves to
  the progress copy. Use it for long personal lists (game history), not where
  the foot holds other content people need to reach.

## Interaction responsibilities

Every new or changed control needs an intentional response, including a deliberate
choice to stay still. Evaluate applicable hover, press, focus, selected, disabled,
pending and result states, and the transitions between them. Do not add motion
simply to satisfy a checklist or replay game-event effects on ordinary controls.

- Shared controls and CSS recipes own reusable feedback; callers own task state
  and composition. Fix a missing shared interaction at its owner after checking
  its consumers, rather than patching each page independently.
- Danger actions share primary actions' hover lift/wash, press and keyboard
  feedback, with their own destructive palette. Floating match utilities share
  `settlehex-ui-game-utility`, whether they contain an icon or a text label.
- Keep a segmented control's choices stable when an edit changes only their
  status. The sliding indicator animates selection. If choices genuinely enter
  or leave, the composition owns their presence and the group's resize.
- For a reversible choice such as Ready, show the user's latest intent on
  click, including a quick reversal. Confirm dependent actions from server
  state. Exercise a delayed response and a rejected change in the real flow.
- Existing motion tokens are starting values, not evidence that a transition
  feels right. Judge timing, easing, travel, origin, continuity and interruption
  together. Input must remain responsive during repeat/reversed interactions.
- Inspect control families (buttons, selectors, fields, disclosures, overlays,
  feedback) and user journeys (enter/play, account, recover, select resources,
  finish/replay). Mark states observed, source-only, or unreviewed.
- Production Storybook provides reproducible control/composed states. Use the
  integrated sandbox or route for board occlusion, game state and real transitions.
  Check pointer and keyboard, desktop and phone layouts, and reduced motion.
  A screenshot cannot establish motion quality; a static policy pass cannot either.
- External examples such as TypeUI can inform a specific interaction. Record what
  was borrowed and why. Their palette, timings, scoring and blanket animation
  rules do not override SettleHex's design or reduced-motion choices.

Approved interaction examples should live in real shared components and named
stories. When a user corrects a repeated default, update the owning recipe and
nearest maintained guidance in the same task. A skill-review recommendation is
not applied until the actual skill/routing files change and are verified.

## Ownership

Body-portalled game effects use `--settlehex-ui-z-game-effect` (60), with
placement previews at `--settlehex-ui-z-game-preview` (61). Both stay above
board/HUD chrome and below dialog backdrops/popups (80). Temporary children
can order within the effect layer; do not give game portals independent values
above product overlays. Effects continue behind an open dialog.

- `app/ui/theme.cjs`: canonical spacing, corner, semantic colour, motion, layer,
  shadow and complete typography-role values.
- `tailwind.config.js`: emits those values as CSS variables and semantic utilities.
  It does not redefine existing Tailwind defaults or globally restyle headings.
- `app/globals.css`: owned material and interaction recipes, font registration,
  focus treatment, motion and reduced-motion/transparency behavior.
- `app/_features/home/HomeSkyText.module.css`: title-screen ambient copy over the
  blue field, using semantic home-chrome ink tokens; it does not set the
  wordmark, action-button or popover-panel colours.
- `app/ui/*`: normal product controls over the existing Base UI behavior layer.
- Board/piece rendering and joined gameplay geometry remain bespoke. HUD text,
  materials and ordinary controls consume shared roles without changing anchors,
  command eligibility or hidden-information rules.

## Typography

Choose a complete role: `type-body`, `type-body-small`, `type-label`,
`type-caption`, `type-code-caption`, `type-section`, `type-title`, `type-page`, `type-action-small`,
`type-action`, or `type-action-large`. Every role owns family, size, weight,
line height and tracking. Do not compose `text-sm font-bold leading-6` or
override individual font properties on a consumer.

Use semantic HTML independently: `<h2 className="type-title">` is normal.
Choose tone separately: `text-ink-primary`, `text-ink-secondary`,
`text-ink-muted` or `text-ink-danger`.
The exposed homepage title chrome uses `--settlehex-ui-text-home-chrome` and its
muted companion for small sky-layer copy; product controls and light panels
keep their normal ink roles.

Outfit is the normal UI family, followed by `ui-rounded`, `system-ui` and
`sans-serif`. `DisplayText` explicitly opts into the custom
Black/900 display font. The face has a partial alphabet; unsupported copy falls
back to Outfit for the entire string. Do not make it the default for names or
localization. `BrandWordmark` draws the fitted logo as a single labelled SVG.
The legacy optional Sx icon still has its own Fredoka artwork, not UI typography.

`type-code-caption` owns the full monospace role for technical metadata such as
the lobby server address. Emoji are graphics, not prose: shared avatar and
emoji-option recipes own their glyph sizes separately. Do not override a shared
Button's typography to enlarge an emoji; put the graphic recipe on its child.

`type-chart-tick` is a complete 10px/700/1.2 role for dense chart axes only,
not an alternative body or button size. Replay tick labels use it through the
shared SVG text recipe. Replay materials (rail, markers, thumb, future-score
hatching) live in the recipe owner; plot coordinates and seek logic remain in
the replay components. Player colours remain data, not semantic UI ink.

The Next font variable belongs on the document root, where the foundation aliases
are defined, not only on `body`. Storybook mirrors this scope so portalled text
uses the same loaded face. `TypographyFontInheritance` checks that contract in
the rendered browser; a locally installed Outfit must not conceal a missing webfont.

`DisplayText variant="celebration"` owns the win-heading role: 32–48px responsive
size, 900 weight, 1.15 line height, zero tracking. Consumers do not override the
individual role variables.

Compact `type-hud-*` roles retain the measured cockpit/desktop sizes, weights,
line heights and tracking for counters, timers, names and tooltip text. They are
not substitutes for ordinary form/body text. The `type-home-*` roles preserve the
approved play-action and secondary-marker metrics. Both families are shown in
the foundation catalog; adding a role requires a real repeated use, not a way to
hide a page-local override. The trailing `type-home-marker` is 16px at phone
size as well as desktop size; weight and colour keep it secondary.

## Geometry

Use `p-ui-5`, `gap-ui-3`, `mt-ui-6`, etc. for spacing. The main rhythm is
4/8/12/16/20/24/32/48px; 2/6/10/14px steps are available for compact internals,
and the 56px step preserves the existing large-screen game-container gutter.
Avoid introducing a new arbitrary value because one screenshot looks tight.

Corners follow role: `rounded-small` (8px tiles/insets), `rounded-control`
(14px form/play actions), `rounded-panel` (22px panels), `rounded-pill`
(floating utilities/segmented selectors). Pill is a shape, not an emphasis level.

Components own their internal material, padding and typography. Pages own layout,
alignment and available width. Prefer a semantic component variant over local
appearance overrides. Layout widths, aspect ratios, board coordinates and icon
dimensions are not blanket-normalized by the spacing checker.

For banner actions, emphasis follows the available choice rather than the word
on the button: a sole Dismiss uses the flat `subtle` action, while Dismiss paired
with a stronger recovery action uses `ghost` and leaves the recovery action
prominent. Do not use the raised `secondary` action just to make a banner
dismissal visible. Keep the shared 44px small-button hit area in both cases.

## Enforcement and migration

- `pnpm ui:check`: scans app JS/JSX/TS/TSX and CSS using the installed TypeScript
  parser and PostCSS. Flags independent type fragments, literal palette/corner
  utilities, raw spacing utilities, selected inline/CSS appearance properties,
  unknown type roles, spacing tokens and semantic colour names. The semantic
  colour registry is shared with Tailwind; invented names cannot silently compile
  to nothing. Slash-opacity modifiers on semantic colours are rejected because
  this installed Tailwind configuration does not emit them; use a named material.
- `pnpm test:ui-policy`: behavioral fixture tests for the checker and display
  coverage helper. No tests assert production class strings or source nesting.
- `pnpm lint` and `pnpm verify` run the policy locally. Set `UI_POLICY_BASE` to
  an available full commit SHA to also compare the migration ledger against
  that commit. Pushes and pull requests do not run these checks automatically.
- `pnpm ui:inventory`: prints the current inventory for inspection only; it does
  not write or accept a new baseline.

`scripts/design-system/legacy-styles.json` is the exact retained-contract ledger,
keyed by file, rule, value and occurrence count. Its historical name is retained.
`UI_STYLE_EXCEPTIONS.md` explains each owning artwork/data/geometry family. A stale
entry fails too, so old exemptions cannot accumulate.
Do not regenerate the ledger to silence new errors. A genuinely necessary new
exception needs an explicit, documented policy review.

The checker is an engineering guardrail, not a security boundary or a full CSS
interpreter. It does not resolve arbitrary dynamic class construction, imported
style objects, CSS-module selector semantics, or every visual property. Ordinary
consumer appearance overrides still need code review. Stories/tests are not
scanned; the global recipe owner and canonical token module intentionally own
literals.

## Migration history

The counts below record earlier slice boundaries, not the current inventory.
Use [the verification record](../VERIFICATION.md) for recorded checks and limits;
use `pnpm ui:inventory` for the current inventory.

Buttons, fields, dialogs/alerts, panels, popovers/tooltips, metadata disclosure,
banners, account page and account-entry form now consume complete roles and
token spacing. Both email-auth entry points use `SegmentedControl`. Homepage
play-button metrics/material are preserved. `Foundations/Visual language` and
its `TypographyRoles` story display the production contract.

The next slice migrates `SystemAccountMenu`, `IdentityModal`, `MatchAlertControl`,
`SearchingModal`, `PendingFriendChallengeScreen` (since removed: friend invites
are private lobbies now) and `OpenMatchRoom`. These six
consumers now use complete roles, token spacing, semantic tones and role-based
corners, with no remaining tracked findings. Callbacks, pending gates, search
phases and lifecycle ownership are unchanged. Stories cover long identities,
long invitation links, cancelling invitations and rooms with no open seats.

The recovery/postgame/replay slice covers idle/status feedback, interrupted and
unavailable matches, result modal/summary/backdrop, replay status, panel, controls
and score chart. Ordinary result actions use shared Button; the unavailable-page
navigation keeps Link semantics with the existing button recipe. The custom
celebration face, confetti ownership, player colours, pending gates, native seek
semantics and future-score filtering are unchanged.

That slice reduced the ledger to 2,283 occurrences across 70 files: 362 fewer
in the slice and 805 fewer than the initial 3,088. Five tracked findings remain in the
touched consumers deliberately: four data-derived player-colour swatches and
the drawer's flat bottom corners. They were not hidden behind new exemptions.
Shared `app/ui` and `app/account` consumers and the account-entry form also have
no tracked findings. This describes the checker's scope, not every CSS property.

The public-profile/homepage-metadata slice now uses complete roles for profile
names, statistics, history, navigation, descriptor/status and release details.
The profile avatar has a central graphic-size recipe; its colour remains account
data. Profile lookup/date/result logic and encoded replay hrefs stay unchanged.
PublicProfileView and SystemTopChrome have no tracked findings. The ledger is
now 2,181 occurrences across 68 files: 102 removed in this slice, 907 removed
since the initial inventory. HomeTitleChrome retains 39 explicit findings in
legacy exported action-style metadata, optional logo artwork and the existing
pending spinner; approved mode-button internals and wordmark fitting are intact.

The shared-feed slice migrates FeedPanel, ChatPanel and GameLogPanel completely
within the checker, plus FeedTokenRow prose and spacing. Transcript body uses
`type-body-small`, player/dev-card names `type-action-small`, and the compact
composer `type-label`. Header, footer, composer and current-entry materials are
owned by globals.css; standalone feeds use the existing lighter HUD material.
The desktop dock and mobile drawer still own placement, dimensions and opening
behavior; neither was migrated in this slice. Composer padding keeps its ~36px
height. Fourteen explicit miniature tile/card-art findings remain in FeedTokenRow.
That slice reduced the ledger to 2,077 occurrences across 65 files.

The game-chrome slice then migrates LeftMetaRail, MobileMetaDrawer, MobileMatchMenu
and metaPanelChrome, plus the three desktop utility overrides in GameScreen.
Feed panels use 22px corners, tooltips 8px, menu rows 14px and utility/tab pills
full rounding. The drawer has 22px top corners and a square bottom edge.
The menu/drawer use pane density; desktop feed and utility controls use HUD density.
Typography is complete action-small/caption roles, with 44px phone tab/menu targets.
Geometry, callbacks, stored preferences and the phase-coupled desktop feed timers
remain owned by their existing components. New Game Chrome stories cover these
production owners, while the integrated sandbox checks the actual play-screen fit.
That slice reduced the ledger to 1,973 occurrences across 61 files: 104 removed,
1,115 removed since the initial inventory, and no added exceptions.

The game-information slice extracts GameSettingsDialog and GameRulesDialog from
GameScreen without moving state, audio persistence or rule calculation. Both reuse
Dialog/Button and 8px inset rows; labels use action-small and values label roles.
Rules use two wrapping columns to contain long identifiers. Their four production
stories cover audio on/muted, standard/custom rows and dismissal/focus behavior.
The current ledger is 1,937 occurrences across 61 files: 36 removed in this slice,
1,151 removed since adoption. No added exceptions or new primitive.

The completion pass covers trade/discard/development-card selection, live-match
loading, compact HUD typography/materials, approved home-action recipes and
developer-tool control chrome. `Compact HUD` and `Trade And Resource Selection` catalog the
production components. Mini-card/tile/SVG artwork and social-image composition
retain their coordinate contracts; they are not unfinished product controls.
Never infer integrated gameplay verification from Storybook alone.

The white-on-lime primary face uses a small green text shadow to help define
the letter edges. This leaves the palette and its contrast limitation in
place, especially for the small hint. See **Compare** in the library.

## Shared motion owners (26 October 2026)

The approved family is **quick, connected and lightly tactile**. Its canonical
values live in `app/ui/theme.cjs`. Feedback movement takes 140ms, selection 190ms,
reveal 220ms, resize 240ms and update 180ms. The standard fade is 190ms linear.
The movement curve `cubic-bezier(.2,.8,.2,1)` covers most of a short transition
in its first two frames, which can make faint highlights look instant. Recipes and
reduced-motion overrides live in `app/globals.css`; feature components do not
copy durations, observers, timers or reverse animations. Legacy motion tokens
remain for unmigrated surfaces; live feed arrivals now consume the update token.

Use the existing `Button`/`IconButton` for feedback, `SegmentedControl` for
mutually exclusive actions, and `Switch` for a labelled boolean. These controls
inherit their recipes. The segmented indicator supports any option count and
RTL; compact density is for narrow replay controls, not a separate motion style.
Switches use the replay progress bar’s lime (`switch-track-on`) when on and
blue-grey (`border-default`) when off. A fine shadow separates the white thumb
from either track. The thumb travels half the padded track width so its inset
stays even when the HUD scales.
Keep the light `surface-positive` wash for labels such as Ready.

```jsx
<ResizeRegion axis="width">
  {showCards && <CurrentCards cards={visibleCards} />}
</ResizeRegion>
<Disclosure open={open} onOpenChange={setOpen} trigger={<Button>Details</Button>}>
  <CurrentDetails />
</Disclosure>
<Switch checked={reveal} onCheckedChange={setReveal}>Reveal all hands</Switch>
```

`ResizeRegion` measures intrinsic content and transitions one outer dimension in
both directions. Keep the wrapper mounted when its children disappear. Height
(the default) clips overflow while resizing with a shared 6px breathing room
for the existing focus outline; width preserves overflow for card hover. Width content is intrinsic/max-content; use height mode for wrapping
content. The measured axis is owned by the primitive, including when passing
other inline style props. Avoid conflicting fixed sizes on that axis. Without
ResizeObserver it falls back to intrinsic layout. It keeps no removed children,
so private card identities disappear immediately while empty geometry shrinks.

`Disclosure` uses the installed Base UI Collapsible for lifecycle and measurement.
It keeps current children live during closing, marks them inert immediately, and
returns focus to its trigger when closing from inside. Callers must update/remove
private contents when visibility changes; closing alone is not a privacy filter.
A trigger must support a DOM ref (native button or shared Button). The optional
`header(control)` slot composes that same owned trigger beside sibling actions;
keep it in place across open/closed states. ReplayPanel uses this for whole-panel
collapse as well as its nested chart disclosure. Bound tall content with a
scrollable viewport rather than clipping it to a fixed panel height. Use existing
Dialog/Popover/Drawer owners for overlays; do not substitute Disclosure for them.

Production consumers: ReplayPanel's perspective selector, reveal switch and chart;
PlayerActionContainer's embedded dev-card bay. The forced purchase shell and
card/resource anchors remain owned by gameplay. GSAP flights, dice, audio and
mobile drawer choreography retain their separate owners.

Dialog and AlertDialog share a 220ms opacity/6px travel/.985 scale recipe; Popover
uses the same reveal timing with travel toward its trigger. Tooltip uses quieter
140ms/3px travel. Base UI owns their lifecycle, focus and dismissal; starting/ending
CSS transitions retarget from the current frame on reversal. Reduced motion removes
duration, travel and scale. Field borders, meta links and game-menu rows inherit
shared feedback timing. Feature components must not add their own overlay timers.

For a compact action menu during play, use `settlehex-ui-quick-menu` on the
Popover. The profile and mute actions start partially visible at full size,
travel 3px over the 140ms feedback interval and close in 90ms. Check from
click to visible options, including the first open. Keep the standard reveal
for larger popovers such as the lobby player card.

AccountEntryModal and AccountPageView wrap changing content in ResizeRegion. Keep
fields mounted across sign-in/create-account mode changes; do not key/remount the
form for a decorative transition. Error and guest/auth content resize in both
directions. Existing dialog scrolling still owns tall phone content. These changes
also reach in-game settings/rules and confirmations through existing shared owners.
Feed arrival/highlight and desktop panel adoption are described below; phone
drawer choreography remains owned by Vaul.
No Motion dependency was needed for the pilot or overlay adoption.

Reference choices: [Base UI Collapsible](https://base-ui.com/react/components/collapsible)
provides lifecycle; [ResizeObserver](https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserver)
provides intrinsic geometry; [TypeUI](https://www.typeui.sh/micro-interactions)
informed the shared feel, not an assumed implementation. Verify new consumers
with rapid reversal, removal, keyboard/focus, reduced motion and their real layout.

### Quiet feeds and reversible desktop panels

`FeedPanel` owns arrival classification through `feedArrival.js`. Initial history,
batches, prepend/replacement/removal and unchanged-key rerenders stay quiet. One
appended live chat row gets one cue with half the shared travel. Desktop chat
uses the 220ms reveal so the fade is still visible as the row scrolls into
view. Other feeds use the 180ms update. GameLogPanel tracks new outcomes
inside each group and animates them once. Stable row keys are required for meaningful
identity. Empty-state rows use `animateArrival: false`. Use `arrivalMode="quiet"`
for history/replay changes, even a single forward seek; GameScreen passes this
explicitly through both rail hosts. ChatPanel accepts the same policy.

Replay selection updates its in-place background/ring over the shared selection
time. Content is never retained for exit, so removal/privacy changes are immediate.
Quiet/replay feeds disable tail-following, including idle and forced resume;
current-row seeking can still bring that row into view. Live feeds retain their
manual-scroll and sent-message resume policies, owned
by FeedPanelScrollState; motion does not change them.

Fixed-layout surfaces can consume `settlehex-ui-motion-layout` for width/height/top
with canonical resize timing, and `settlehex-ui-motion-presence` with `data-open`
for reversible opacity/travel/visibility. These CSS recipes do not own semantics:
the consumer must make closed content inert/aria-hidden and keep a reachable toggle.
Use ResizeRegion for intrinsic content; do not add measurement for known geometry.

DesktopMetaDock keeps both panels open by default. The same button toggles
each panel in both directions. A frame clips its mounted transcript at its last
open size while closing, preserving the draft and scroll position. The shared
Tooltip labels each minimised button. Reduced motion removes transition delays.

Drag the right edge of either open panel for a shared width. Double-click or
press Enter on the edge to restore automatic sizing. Width starts at 300px
for manual resizing and stops before the board or at 448px. On tight screens
the panel can fit down to 250px without replacing the saved preference.
Dragging the divider down shrinks chat to its minimum height, then moves it
down until the stack runs out of room. The bottom edge resizes the lower panel.
Save preferences locally on release. During a drag, apply dimensions directly
to the frames and bodies so changing size does not invalidate inherited
styles on every event in the log.

### Current-position rows: complete interaction ownership

Use `SelectableRow` for a clickable row that activates/locates the current item:

```jsx
<SelectableRow current={isCurrent ? "step" : false} onActivate={seekToEvent}>
  <EventContent />
</SelectableRow>
```

The owner supplies hover, pointer/keyboard press, visible focus, disabled gating,
current/deselected transitions and reduced motion. Without `onActivate` it renders
static content with no control role or tab stop, even when current. `density="compact"`
preserves transcript geometry; ordinary rows default to a 44px minimum height.
Children may contain rich display content but no nested links, inputs or buttons.
Use the appropriate radio/listbox/tab/link owner for those different semantics.

Current appearance and feedback are separate layers. Theme's `surface-current`,
`surface-row-hover` and `surface-row-press` control material; canonical selection
and feedback tokens control transitions. The current soft white fill shares the
transcript-position material. No stripe or gold winner outline. Hovering/pressing the current item
adds feedback without removing its position cue. Selected/deselected rows fade in
place, preserve text layout and retarget from their current opacity on reversal.

The installed [Base UI Button](https://base-ui.com/react/components/button) supplies
non-native button handling for rich content; the [APG button pattern](https://www.w3.org/WAI/ARIA/apg/patterns/button/)
informs activation/focus semantics. Our owner additionally cancels held Space
activation on blur/disable so release cannot seek a different row. Feature code
must not recreate role/tabIndex/key handlers or copy hover/selection CSS.

Acceptance is a complete state interaction, not just an animation or callback
assertion: exercise hover, press, focus, selected and deselected, disabled,
read-only, reversal and reduced motion as applicable. A shared duration alone
does not mean a component has adopted an interaction family.

### Panel tabs and persistent choices

Use `Tabs`, `TabsList` and `TabsPanel` from `app/ui/Tabs.js` for horizontal panel
navigation. `TabsList` takes labelled `{value, label, disabled}` options; the
controlled root takes `value`/`onValueChange`. Installed Base UI owns IDs, linked
panels, roving focus, arrow/Home/End navigation and indicator measurement. Focus
activates these immediately available panels; no feature keyboard handlers or
measurement loops. RTL applications supply Base UI DirectionProvider and DOM dir.
Use SegmentedControl for mutually exclusive actions without associated panels.

The selected tab indicator moves over canonical selection timing; hover/press
layers use canonical feedback timing. Inactive panel contents are not retained
for decorative exits. MobileMetaDrawer keeps Vaul dismissal/gesture ownership
and its existing feed mounting policy; selection changes do not delay data.

Use `ToggleButton pressed={value} onPressedChange={setValue}` for persistent
native-button selection. It owns aria-pressed, native activation, disabled/no-
callback gating, shared feedback and inset keyboard focus. Callers may implement
exclusive selection by ignoring the requested false value and selecting an ID.
Cockpit Log/Chat do exactly that, preserving existing GameScreen behavior; Vaul
owns closing. Use Switch for a labelled boolean setting. SwatchPicker composes
ToggleButton with the swatch material, preserving player colours and selection
rings, and supports both group and option disabled states. `compact` sets the
twelve colours in two rows of six across the field's width with smaller
swatches, for the profile editor where they line up with the emoji grid.
An option can supply a disabled reason. Its faded swatch keeps a lock and
remains focusable so hover, keyboard focus and touch can reveal the explanation
in the shared tooltip.

Shared `settlehex-ui-choice` CSS owns feedback/selection durations, disabled state
and reduced motion. The canonical press-scale token is .97; no local animation
classes or handlers are required. Swatch focus remains outside its ring; clipped
cockpit controls use an inset focus outline. Panel tabs and persistent choices
share the motion family but retain different keyboard and accessibility roles.

References: [Base UI Tabs](https://base-ui.com/react/components/tabs) and
[APG tabs](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/). The named Storybook
scenarios exercise these contracts; each integration
needs its own rendered verification. Installed Vaul outside-content accessibility
and whole-game gesture/performance qualification remain separate.


### Production overlay lifecycle

Use a dismissible inline banner when the player can continue without a
decision. Give `Banner` or `StatusBanner` a short title and `onDismiss`
for a compact row. Add `onRetry` and `retrying` for recoverable failures.
Keep confirmations to the question and actions when those explain the
choice. A short `Dialog` with actions and no body centres the prompt.
`AlertDialog` starts on the safe action. Keep keyboard focus visible on
the controls and leave the popup surface unoutlined. Forms can use
`showClose` for the shared close button.

Keep Dialog/AlertDialog mounted and change their `open` prop. An outer
`open && <Dialog ...>` bypasses the shared exit. For lazy imports use
`<LazyDialog component={LazyFeatureDialog} open={open} ... />`: it delays first
activation, then retains the lightweight owner. Base UI unmounts popup content
when its transition completes. Put disposable form state below that popup
boundary (IdentityForm and TradeDiscardForm are production examples), so a
completed close resets a session and a reversed close retains continuity.
No feature timers or cloned private-content snapshots are needed.

`Dialog dismissible={false}` blocks backdrop/Escape dismissal, while explicit
feature actions still control `open`. Forced discard/dev selection and mandatory
idle acknowledgement use this contract. `titleClassName="sr-only"` lets a custom
result composition keep an accessible dialog name without a duplicate heading.
During exit the popup is inert. Keep payloads live; cancel commands when their
underlying alert/permission disappears. Match alerts retain display copy only.

Verify the actual parent closing the feature, not only a permanently mounted
Storybook instance. Include cold lazy cancellation, exit/reversal, form reset,
keyboard focus, forced dismissal and reduced motion. Record source-only paths
as source-only in the qualification receipt for the work.

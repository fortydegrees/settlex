# SettleHex UI Context

Use this file before SettleHex UI, HUD, animation, audio, copy, or visual-tuning work. It is a routing layer, not a second design system.

## Entry Points

- Browse the [component library](http://localhost:3000/dev/ui/library) after
  `pnpm dev` or [Start Here](http://localhost:6006/?path=/story/foundations-clarity-guide--start-here)
  after `pnpm storybook`. See [UI patterns](UI_PATTERNS.md) for the intent
  behind each example, including how to place feedback and trim copy.
  The [v1 visual review](V1_VISUAL_REVIEW.md) maps each journey to its examples
  and separates the desktop reference from open design questions.
- `app/_features/game/board/README.md`: board rendering, geometry, placement previews and
  colocated tests. `app/_features/game/GameScreen.js` remains the screen composition owner.

- `docs/agent/DESIGN_SYSTEM.md`: current enforced foundation contract and staged
  migration boundaries. Use complete `type-*` roles, semantic colours and
  `*-ui-*` spacing; do not introduce new typography fragments or raw corners.
- `docs/agent/skills/settlehex-design/SKILL.md`: compatibility pointer; old styling recipes are retired. Current authority lives in DESIGN_SYSTEM.md.
- `docs/agent/skills/settlehex-design/DESIGN_REVIEW_CHECKLIST.md`: checklist for one-off visual audits and pre-redesign critique.
- `docs/agent/skills/settlehex-design/ADDING_SHARED_PRIMITIVES.md`: extra workflow only when adding or extending reusable `app/ui/*` primitives.
- `app/_features/dev/sandbox/README.md`: real board UI sandbox. Use for gameplay HUD, board, opponent box, turn controls, dev-card, award, robber, and card-transfer presentation.
- `app/_features/dev/effects/README.md`: isolated effects lab. Use for tuning deterministic animation/audio runners without needing a live game state.
- `app/_features/game/README.md`: component and HUD context. Use before editing shared SettleHex components.
- `app/_features/dev/ui/`: standard UI showcase for shared product-surface primitives.
- `docs/agent/UI_CATALOG.md`: production component ownership and the current
  Clarity ButtonFamily/Foundations reference. Its approved role-based corner and
  shared-material rules supersede older ad hoc button snippets in the brand guide.
- `docs/agent/TESTING.md`: testing policy and dev-surface verification matrix.
- `docs/agent/PROJECT_RECORD.md`: concise decisions and provenance pointers. Use owning surface guides and the UI catalog for detailed current guidance.

## Agent Reminders

- Pick the surface role first: gameplay HUD, title surface, standard product control, status, or quiet metadata.
- Use the current game screen as a game-feel reference, without treating unfinished controls as approved composition. The homepage has useful decisions, but it is not proof that generic landing-page or stock component styling is correct.
- Preserve existing visual language before introducing a new treatment. For SettleHex, prefer the current glass/HUD language, player-color identity, and existing motion families.
- For changes inside a surface, including hover hints, incoming items and transient errors, use the [interaction grammar](DESIGN_SYSTEM.md#interaction-grammar-locked-3-december-2026) and [visible transition check](TESTING.md#visible-transitions). Check existing behaviour before replacing an interaction.
- For homepage work, use the title/client direction: actual table first, bottom mode dock, account-first top-right chrome, quiet metadata, and ambient board life. Avoid active-match HUD chrome unless entering a real match.
- For shared product UI, inspect `UI_CATALOG.md`, production Storybook stories and `app/ui/*` before adding local one-off controls or external-library patterns.
- Check the relevant dev surface for the exact UI state being changed. Do not generalize from one viewport, one player perspective, or one preset.
- For presentation-only UI, animation, audio, copy, timing, or CSS tuning, prefer focused manual/dev-surface verification. Add tests only when changing shared logic, reusable helpers, event wiring, state flow, or locking a regression.
- For game rules, state transitions, sync/race fixes, and server-authoritative behavior, use test-first or focused regression tests.
- For local/opponent/spectator presentation, identify the viewer perspective explicitly before changing anchors, frozen counts, privacy, or effect timing.
- When a user asks for a small visual tweak, keep the diff small. Prefer caller-specific overrides and local constants over broad component rewrites.

## UI Work Triage

Use `app/_features/dev/sandbox` when the change depends on real board layout, viewer seat, player HUD, opponent HUD, live effect anchors, or board state.

Use `app/_features/dev/effects` when the change is an isolated effect runner, cue timing, audio mapping, or deterministic replay.


Use `app/_features/dev/ui` when the change is a shared product primitive from `app/ui/*`, not bespoke board chrome.

Use focused behavioral tests or Vitest when the change modifies helpers, selectors, event payloads, state gating, or a regression that should stay locked in.

## Canonical Viewports

- Desktop board tuning: start with `1440x900`.
- Mobile portrait sanity check: start with `390x844`.
- For responsive work, use the [desktop review handoff](V1_VISUAL_REVIEW.md#responsive-handoff)
  for known collisions, short viewports and device checks.
- Only add wider/narrower viewports when the touched surface has a known breakpoint or collision risk.

## Updating This Context

When a UI session reveals a repeated correction, add it to the closest surface README or to `docs/agent/PROJECT_RECORD.md`. Keep this file as the index; do not turn it into the full history.

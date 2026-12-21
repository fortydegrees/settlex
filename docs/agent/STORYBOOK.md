# Storybook UI Catalog

Storybook is SettleHex's executable reference for standard product UI. It
renders real production components, CSS, copy, valid states, and motion without
requiring a live match or provider graph.

## Commands

- `pnpm storybook` — build `game-core`, then run Storybook on port 6006.
- `CI=1 pnpm build-storybook` — build the static catalog.

Open [Foundations → Clarity guide → Start Here](http://localhost:6006/?path=/story/foundations-clarity-guide--start-here)
for the same component library as [the development page](http://localhost:3000/dev/ui/library).
Use **Feedback** to simulate failure and retry, **Motion** for timings and
**Compare** to view the colour trials. Expand **Open individual stories** for
the detailed states. [UI patterns](UI_PATTERNS.md) explains which to use. The
[v1 review](V1_VISUAL_REVIEW.md) records the reference sizes and follow-up checks.

## Scope

Use Storybook for `app/ui` primitives, account/identity UI, homepage/lobby
chrome, alerts/recovery, postgame, and replay controls. Use the SettleHex sandbox,
effects lab, or real route for board, gameplay HUD, game-event effects, audio,
haptics, and provider/network behavior.

## Adding Standard UI

1. Read `docs/agent/UI_CONTEXT.md` and the SettleHex design skill.
2. Find the owning component or pattern in `docs/agent/UI_CATALOG.md`.
3. Inspect its primitive and composed stories.
4. Reuse or extend the shared production component.
5. Add a named story for a meaningful production state or copy branch.
6. Derive copy/state from production helpers; do not paste a second copy model.
7. Verify interaction, desktop/mobile layout, and reduced motion.

Stories must be deterministic, network-free, and production-valid. Controls
may vary safe presentation values but must not create impossible product state.

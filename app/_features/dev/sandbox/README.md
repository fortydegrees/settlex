# SettleHex Dev Sandbox

`/dev/sandbox` is the default live-board surface for SettleHex UI, HUD, animation, and audio iteration.

Use it when the change needs the real board screen, player perspective, HUD anchors, or board-state-driven layout.

## Best For

- Local player HUD, opponent boxes, resource/dev-card rails, turn controls, dice, and left meta rail checks.
- Presentation effects that depend on board/HUD anchors, such as dev-card play, card transfer, robber motion, Longest Road, Largest Army, and city upgrades.
- Viewer-perspective checks. Use the viewer-seat control to compare local, opponent, and spectator-like presentation.
- Fast value/timing/CSS tuning where a focused manual pass is more useful than adding tests.

The sandbox uses the shared game camera. Open `?preset=production-eight-current` to test a payout during a glide. Add `&momentum=0` to compare the original pan on the same board.

Add `&resources=cards` or `&resources=icons` to compare hands without modifying the saved preference. Start with `/dev/sandbox?preset=sparse-hand&resources=cards&viewportWall=1` to see four Sheep followed by one Wheat. Narrow the viewport to 320px to stack the Sheep, then widen it to spread them out again. Use `year-of-plenty` and pick Wood and Brick to insert two new groups before Sheep, Wheat and Ore. The `discard` and `trade-ready` presets exercise removing and restoring the last card of a type.

For purchases, open [Build and draw](/dev/sandbox?viewportWall=1&preset=paid-builds&resources=cards&viewerSeat=0).
The player can place a settlement, upgrade a city, build a road and draw a development card
in that order. The last purchase empties the hand. Cancel a placement first to check that
the resources stay put. Use `dev-card-ready` to try buying twice or landing on an existing stack.

For plays, open [Play development cards](/dev/sandbox?viewportWall=1&preset=play-dev-cards&resources=cards&viewerSeat=0).
Reload between cards. Move the robber to Sheep 6 to choose a victim, place both free
roads or take the same resource twice with Year of Plenty. For Monopoly, Wood collects
four cards from three players and Ore collects none. Use `&resources=icons` to compare.

In [Last road to first roll](/dev/sandbox?preset=final-road), place any of the
three highlighted roads. Listen for Ripple as the settlements and roads lift
in pairs, starting at that road. Press Reset to repeat the move. Roll immediately
to skip the transition, or use reduced motion to hear just the cue.

## Desktop 1v1 hand

Open the [full hand at seat 0](/dev/sandbox?viewportWall=1&preset=duel-full-hand&viewerSeat=0&resources=icons)
and compare 1023 × 768, 1024 × 768, 1200 × 750, 1440 × 900 and 1600 × 900.
Use `count=0` through `count=7` to deal a smaller opening hand or
`resources=cards` to change the display. The regular game owns the layout.

- Hover over the fan to check that it lifts and brightens while the build
  buttons stay visible. Click or tap to toggle the tray. Watch the buttons
  tuck away before the cards rise and return only once the cards disappear.
  Reopen mid-slide to check that the tray reverses without pausing.
  At 1200 × 750, [the drawer check](../../../../scripts/design-system/duel-dev-tray.js)
  samples both directions with Playwright CLI `run-code`. Repeat with reduced motion.
- ArrowUp or ArrowDown focuses a card and Escape returns focus to the fan.
  Try Year of Plenty to check the handoff from the fan to the resource picker.
- Open Trade, give four wheat and widen the log. Resize the viewport with
  the drawer open. Receiving wood should enable Confirm in both displays.
- Compare a 1920 × 1080 CSS viewport with 3840 × 2160. Check the feed,
  player panels, trade flights, End Turn and the opponent’s dice anchor.

## Before Editing

- Read `docs/agent/UI_CONTEXT.md`.
- Read `docs/agent/skills/settlehex-design/SKILL.md` before changing visual styling.
- Use the owning surface guides and UI context for current HUD/effect guidance; record new decisions in `docs/agent/PROJECT_RECORD.md`.
- Identify the exact preset, viewer seat, and viewport that proves the change.

## Verification Defaults

- Desktop: `1440x900`.
- Mobile portrait: `390x844` when the change touches responsive HUD/layout.
- For presentation-only tuning, a sandbox check plus `git diff --check` is usually enough unless shared logic or wiring changed.
- For effect/event wiring, add or run the focused source/Vitest tests for the payload, registry, helper, or component seam.

## Guardrails

- Do not use sandbox-only controls as proof of server-authoritative behavior.
- Do not mutate game state for replay buttons unless the feature explicitly needs that.
- Keep dev-only CustomEvent bridges scoped to sandbox usage.
- Respect privacy: opponent/spectator presentation should not reveal hidden resource or dev-card faces.

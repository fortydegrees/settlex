# Testing

Tests should protect observable behaviour and important system contracts. A
large test-file count is not useful when assertions only freeze how the current
implementation happens to be written.

## Test selection

`pnpm verify` builds and tests the rules, runs the server, library, script and
application tests, then runs lint and the UI policy checks. `pnpm test:scripts`
runs the board lab, notation, release and contributor-tool tests on their own.
The [database instructions](../getting-started.md) and
[native worker guide](../../native/settlegraph/README.md) describe the optional integration fixtures.

Use the smallest layer that proves the requirement:

1. Engine rules and state transitions: deterministic engine or real
   boardgame.io reducer tests.
2. Server, authentication, and match lifecycle: call the real handler or
   manager with controlled adapters.
3. UI state and presentation decisions: test a pure model or helper.
4. Component semantics and interaction: render or exercise the real component.
5. Visual layout, CSS, animation timing, and copy: Storybook, the relevant SettleHex
   dev surface, or focused browser verification.
6. Source and configuration inspection: only when the inspected artifact is
   itself the runtime contract, such as Caddy, Docker, shell scripts, manifests,
   patches, or Next route-export constraints.

Do not add tests whose only evidence is an exact:

- CSS or Tailwind class;
- copy string or heading;
- import path or component nesting choice;
- local variable, hook, dependency array, or state-setter name;
- implementation-specific animation or memoization pattern.

These checks break harmless refactors while proving neither rendering nor
interaction. If a runtime behaviour matters, expose it through a pure helper,
rendered component, reducer, handler, or browser flow and test that boundary.

## Durable coverage

Preserve strong automated coverage for:

- deterministic engine rules, move validation, and game-over state;
- reducer state IDs, logs, and replay reconstruction;
- authentication, authorization, credentials, and private player state;
- match creation, joining, leaving, recovery, alerts, timers, and forfeits;
- archive persistence and winner/participant results;
- deployment and public-route security contracts;
- reusable UI state models and interaction helpers.

Presentation-only tuning should use the sandbox, effects lab, viewport wall,
Storybook, or focused browser checks. Add a regression test when presentation
work changes shared logic, event wiring, cleanup, ownership, or state flow.

### Visible transitions

For each changed interaction, try the real caller in a composed story or on
the route. Compare with the old behaviour when reworking a surface.

1. Watch at normal speed. Exercise the applicable pairs, such as hover in/out,
   press/release, show/dismiss, expand/collapse or selection and reversal.
   Include details inside the control and anything displaced by the change.
2. Verify that the change remains perceptible across several frames in each
   direction. Look again about 33ms into a fade and near its midpoint.
   A short recording or frame samples work. Check the actual colour, opacity or position while
   in view, including on a full scrolling feed. A CSS duration, animation
   event, endpoint screenshot or passing `pnpm ui:check` alone can't show this.
3. Reverse before settling where possible. Check reduced motion keeps the
   result, focus and input response without movement or delay. In the handoff,
   name the surface and behaviour checked, deliberate exceptions and any gaps.

For pointer feedback, [hover-audit.js](../../scripts/design-system/hover-audit.js)
samples both directions on the current local page. With Playwright CLI available,
open a local Storybook **iframe** or dev route in a task-owned session, arrange
the state (e.g. open a menu), then run from the repository root

```sh
playwright-cli --session="$PLAYWRIGHT_CLI_SESSION" run-code --filename=scripts/design-system/hover-audit.js
```

Use a normal-motion desktop viewport. Inspect `instant` properties even when
another part of the same control animated. `frontLoaded` flags CSS fades whose
timing covers at least 70% of the transition by 33ms (two frames at 60Hz).
The percentage describes easing progress, including any delay. Use it to pick
what to watch at normal speed. The actual pixels also depend on opacity,
contrast, clipping and other layers. Fast movement is intentional and excluded
from that warning. Check `inspect` entries manually.
The probe only hovers reachable control centres. It samples common styles on
existing elements. It cannot judge feel, clipping, dynamic popups or new nodes.
Use the checks above for those and close the task-owned session when finished.

### Server-backed controls

Hold the response open and check the visible state **before** releasing it. For
a reversible choice, click twice and complete replies out of order. For a write,
test both a rejection and a committed write whose reply is lost. Where a stream
also delivers the result, deliver the echo before and after the HTTP reply.
Check that a retry targets the original account, seat or message, and that
recovering an older request preserves the latest choice.

The local `/dev/leaderboard?preset=filter-failure` fixture lets you click
**Around me** and verify restoration of **Top players**. Use network throttling
to check the selected segment and the busy results before the route resolves.
For lobby Leave, check the first lobby-list paint with a cold and warm destination
and hold the leave request open across both.
Hold create and join open to check the room layout, disabled seat controls,
rejection and a competing player taking the final seat. For ranked search,
release the initial POST while the opponent is absent: the Ranked 1v1 icon
should still spin. Cancel and check it stops before the DELETE returns.

## UI Verification Matrix

For navigation that previews its destination, hold the data request open and
compare the first destination frame with the confirmed page on desktop and
phone. In the lobby, measure the seats, rules, chat and footer during create,
join from the list and direct invite entry. Include a new player whose name
arrives after the click.

Use this matrix to choose the smallest check that proves a UI change. It does not replace focused tests for logic, event wiring, or regressions.

| Change type | Canonical surface | First viewport/state | Verification default |
| --- | --- | --- | --- |
| Gameplay HUD, opponent boxes, resource/dev-card rails, turn controls | `/dev/sandbox` | `1440x900`, relevant preset and viewer seat | Manual/dev-surface check plus `git diff --check` for tuning-only changes |
| Mobile HUD or responsive layout | `/dev/sandbox` | `390x844`, same preset/state as desktop | Manual/dev-surface check; add focused tests only for shared logic or regression locks |
| Anchor-dependent board effects | `/dev/sandbox` | actor and non-actor viewer perspectives | Sandbox replay or real flow; focused payload/registry tests when wiring changed |
| Isolated effect runner or audio cue timing | `/dev/effects` | selected effect replay, normal and reduced motion when relevant | Lab replay; focused lint/tests for runner, registry, cue, or helper changes |
| Left meta rail connector geometry | `/dev/sandbox` | log-only, chat-only, both-open states | Visual comparison in the real game shell |
| Shared product UI primitive | Storybook, then `/dev/ui` | desktop first, mobile if responsive | Component interaction tests when API or shared behavior changed |
| Game rules, race conditions, server-authoritative state | Focused Vitest/game-core tests | reproduced failing state or server log sequence | Test-first regression; sandbox/browser checks are secondary |

Use focused checks for small changes; broaden verification when shared logic or state flow changes.

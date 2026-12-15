# Working on SettleHex

## Code ownership

- `game-core/`: deterministic TypeScript rules and game state.
- `lib/game-runtime/`: boardgame.io registration, setup, moves and privacy.
- `server/`: live games, timers, bots and archives.
- `app/`: website and game UI; board rendering lives in `app/_features/game/board/`.
- `lib/server/` and `app/api/`: accounts, database access and website APIs.

See [architecture](docs/architecture/overview.md) and
[getting started](docs/getting-started.md) for setup and a source reading path.

## Changes and verification

- Keep changes focused; preserve unrelated work.
- Use pnpm. Do not create or update `package-lock.json`.
- Ask before adding dependencies or changing build tooling.
- New engine code should be TypeScript. Rules remain server-authoritative and
  deterministic: no wall-clock or `Math.random()` behavior in the engine.
- Follow [the testing guide](docs/agent/TESTING.md). Test behavior and contracts,
  not source-text implementation details. Use focused manual checks for visual
  or sound tuning, and regression tests for shared logic or state-flow changes.
- For UI work, start with [UI context](docs/agent/UI_CONTEXT.md), [design system](docs/agent/DESIGN_SYSTEM.md) and the existing
  [component catalog](docs/agent/UI_CATALOG.md). Reuse existing components and
  verify their meaningful states in Storybook or the game dev surfaces.
- For every new or changed interaction, including small HUD details and error
  messages, use the [shared motion rules](docs/agent/DESIGN_SYSTEM.md#interaction-grammar-locked-3-december-2026).
  Check what appears, disappears, moves or changes emphasis. Preserve subtle
  transitions in both directions. Before calling it done, [watch the change in
  its actual context](docs/agent/TESTING.md#visible-transitions) and say what
  you verified, what intentionally stays instant and any gaps.
- For server-backed controls, use the [interaction patterns](docs/agent/DESIGN_SYSTEM.md#controls-that-contact-the-server) and verify feedback with a [delayed response](docs/agent/TESTING.md#server-backed-controls).
- Record significant architectural decisions in
  [the project record](docs/agent/PROJECT_RECORD.md).

## Sourcing game art and sound

When a task calls for a new prop, terrain material, texture or sound, include
the [Patch asset catalogue](https://patch.gg/create/toolbox/assets) in the
search. Compare candidates with the current theme or sound family. For an
asset we ship, keep a local copy and record its original source, per-asset
licence and required credits.

For Blender tasks such as UV mapping, texture baking, mesh cleanup or GLB
export, consult the relevant [Patch Blender skill and demo](https://github.com/patch-gg/cloud-blender-skills#the-skills).
Use it with local Blender when it fits the task (`--local` with their runner).

## Production

Never deploy without explicit approval. Before a deployment, run
`pnpm release:status`, follow its required checks, and obtain approval for any
new public release-note copy. Use the deployment runbooks in `docs/deploy/`.
Local verification, pushing source and deploying the website are separate actions.

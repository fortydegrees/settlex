# Architecture and source reading path

SettleHex keeps the rules, live game service and website in one repository.
The boundaries are responsibilities inside that repository, not separate
published packages or a new universal protocol.

## Rules, match service and presentation

`game-core/` contains deterministic TypeScript rules and game state. It does not
own React components, audio or web accounts. The boardgame.io definition in
`lib/game-runtime/Game.js` registers phases, moves, plugins and player views; its move
adapters invoke core rules and translate accepted results into state, logs and
presentation effects. Setup, move adapters and authoritative log/privacy helpers
live beside the factory under `lib/game-runtime/`. Server, browser, sandbox and
archive replay consumers import this shared owner directly.

`createCatanGame` retains its `includeDebugMoves`, `includeEffects` and
`includeServerMoves` options. Production server registration enables server moves;
archive reconstruction disables presentation effects. Board generation requires
the supplied seeded boardgame.io random API. Neutral mode definitions and placement
queue timing remain under `lib/shared/`; visual tuning, effect runners, React and
audio remain presentation-owned.

`server/` hosts live games and owns timers, disconnect/idle handling, bot dispatch
and archival lifecycle. `lib/server/` and Next API routes connect website accounts,
matchmaking and PostgreSQL persistence to that service. Account identity and
match-seat credentials are distinct; joining a game must establish the right seat
rather than trust a client-supplied player number.

The browser renders the state it is allowed to see and sends player intentions.
`app/_features/game/GameScreen.js` composes the board and interface.
`app/_features/game/board/` owns board drawing, geometry, placement targets/previews and
their colocated tests; shared effects and theme owners remain alongside it.
Feature-local owners such as
`app/_features/matches/presence/useMatchClockAndPresence.js` and
`app/_features/matches/matchmaking/usePublicMatchmaking.js` keep
state and the requests/timers that govern it together. The screen still contains
substantial orchestration; this is an incremental cleanup, not a claim that every
responsibility has been extracted.

## Trace one road

1. `app/_features/game/board/Edge.js` handles the selected edge and invokes `moves.placeRoad`
   (or the separate development-card action).
2. `lib/game-runtime/Game.js` defines where that move is available. boardgame.io handles
   its match/turn context; the adapter in `lib/game-runtime/moves/buildMoves.js` calls
   `applyPlaceRoad` during setup or `applyBuildRoad` during normal play.
3. `game-core/src/rules/buildActions.ts` validates normal-play builds; setup
   placement uses `game-core/src/rules/apply.ts`. These update core state. A rejected result becomes `INVALID_MOVE`; the adapter
   emits no successful placement effect on that branch.
4. On success, the adapter emits `placePiece`, appends the semantic `build:road`
   log, handles award/game-over changes and advances setup when appropriate.
5. `effects/GameEffects.js` receives the effect. The registry selects the placement
   runner; that runner decides visual timing and emits the `build:road` audio cue.
   `soundThemes.js` maps the cue to a clip and `AudioManager.js` plays it subject to
   mute/visibility policy.

This separation lets board art and audio change without changing a legal road's
cost or placement rules. Existing effect-duration sequencing is retained; shared
placement timing lives in `lib/shared/placementEffectTiming.js` rather than
importing visual defaults into the authoritative game definition.

## Hidden information and recovery

Private information must be filtered at every client-visible boundary, including
effects as well as game state. The cleanup's effects-plugin player-view filtering
protects purchased development-card types for opponents and spectators. A renderer
hiding a value would not provide that protection. State, logs, archives and replay
perspectives remain separate contracts worth testing. The socket itself is a
boundary too: `server/transport/gameSocketGuard.js` validates every packet before
boardgame.io handles it and withholds the stored initial state, which the library
would otherwise send through no player view.

Public matchmaking treats a lost HTTP response as uncertain, not proof that no
seat was created. `matchmaking/usePublicMatchmaking.js` retains mutation identity for
reconciliation. Request generations reject old responses; a separate search
lifetime guards the continuation from cancellation into bot creation. Sign-out,
unmount or a newer search invalidate obsolete work without clearing a newer seat.
See `PublicMatchmaking.stories.jsx` for real React race scenarios.

The game server publishes the deadline of the active turn or stage with each
timer snapshot. The board uses a round trip to the game server to map that
deadline onto its local monotonic clock. It uses the earliest plausible expiry
so transit and animation time cannot become extra time on the display. The
latest pushed timer takes precedence over the HTTP seed, and the board shows it
only when it belongs to the presented turn and stage. Reconnecting does not
replay the opening jingle, which belongs to a fresh lobby-to-game transition.

## A short reading path

| Question | Start here |
| --- | --- |
| How is a move validated? | `game-core/src/rules/buildActions.ts`, then `lib/game-runtime/moves/buildMoves.js` |
| How does the game register turns and moves? | `lib/game-runtime/Game.js` |
| How are seeded boards and player/effect views prepared? | `lib/game-runtime/setup/` |
| Where are authoritative logs and recipient filtering? | `lib/game-runtime/log/` |
| How are ambiguous requests recovered? | `app/_features/matches/matchmaking/usePublicMatchmaking.js` and its React stories |
| How do server timers reach the board? | `server/timers/` and `app/_features/matches/presence/` |
| Where are board drawing and placement previews? | `app/_features/game/board/Board.js`, `BuildPlacementPreview.js`, `RobberPlacementPreview.js` |
| How does an event become animation/audio? | `app/_features/game/effects/GameEffects.js`, `registry.js`, `placePiece.js` |
| How can I replace art or one sound? | [Customization guide](../customization/themes-and-sounds.md) |
| What should a test prove? | [Testing policy](../agent/TESTING.md) |

The optional native bot worker has additional model and runtime requirements. It
is not a prerequisite for human games or component previews. Expansions, a standalone client SDK and a portable notation are separate
future decisions. No repository split is needed to understand or improve the
current engine/server/presentation boundaries.

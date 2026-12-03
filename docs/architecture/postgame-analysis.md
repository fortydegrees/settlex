# Post-game analysis: options and first version

Status: proposal plus a dev-only prototype (December 2026). Nothing here ships to players yet.

The aim is a way to study a finished match: not only what happened (Match stats already covers that) but whether it went well, where it turned, and what better play would have looked like.

## What we can build on

| Piece | Where | What it gives analysis |
|---|---|---|
| Replay frames | `lib/server/replays/buildReplayFrames.js`, `lib/replays/notationReplay.js` | Full state at every step. Archive rebuilds rerun every logged action through the real reducer, so they are deterministic and verified against `_stateID`. Compact notation (HAN) records rebuild a reduced state in the viewer. |
| Engine rules | `game-core` (`applyResourceDistribution` and the rest) | Any "what would this roll have paid" question can be answered by the rules themselves, not by a reimplementation. |
| Match stats | `lib/replays/deriveMatchStats.js`, `MatchStatsSheet.jsx` | Points by turn, dice against the expected histogram, cards from dice, robber counts and blocked cards, dev-card tracks, key moments with "Watch" links into the replay. |
| Replay panel | `ReplayPanel.jsx`, `ReplayScoreChart.jsx` | Seekable timeline, the "Score over time" chart and the seek-by-chart interaction. |
| SettleGraph bot | `native/settlegraph`, `server/bots/SettleGraphV2Client.js` | A Rust worker. `decide` takes a full boardgame.io snapshot and returns `plannedMoves` **and a `value` in [-1, 1]** for the side to move. It is deterministic: one network pass, then argmax, with no search. The JS client currently discards `value` (`settleGraphV2BotManager.js:60`). The 299 action logits stay inside the worker. The value is **not calibrated** as a win probability. |
| Board lab | `scripts/duel-board-lab/analysis/` | Deterministic JS board scoring and an opening-draft solver (`openingDraftSolverV3`). It could answer "how fair was this board" and "what was the best opening", but it is script-only today. |
| Replay annotations | `annotation.decision` / `annotation.notes` | Only `{playerId, label, action}`, and only from external local capture files. Players never see it (`replayPanelLayout.js`). No candidates and no scores. |
| Notation annotations | `record.annotations` | A free-form slot. Only `tableTalk` is written today. It could carry a stored analysis series later. |

Nothing in the repository evaluates a position in JS. There is no heuristic bot, and pip counts appear only in tile rendering.

## Options, cheapest first

| # | Option | What players see | Compute and storage | Risk |
|---|---|---|---|---|
| A | More per-turn statistics | More cards in Match stats | None new | Low value: Match stats already has most of the cheap facts |
| **B** | **Engine-priced dice luck and production** | Cards received against cards expected, per seat, over time. Expected cards per roll as a production graph. What the robber cost each seat. New key moments: "the swing roll" and "the costliest robber". | In the viewer, about 0.5 ms per roll (measured on a 952-roll bot game in Node). A typical duel has 60–100 rolls, so about 50 ms, computed once. No storage and no server work. | Low. Every number is priced by the engine's own rule. |
| C | Opening review | "Your opening against the solver's best opening for this board", plus a board-fairness read | Package the board-lab solver into `lib/`. Run it once per game, at archive time or on demand. Cost not yet measured. | Medium. The solver profile is versioned for board generation, not for player coaching. |
| D | Bot evaluation graph | A chess-style line of SettleGraph's read of the position across the match. "Turning points" are its largest drops. | The server rebuilds native frames (HAN states are too reduced for the worker) and calls `decide` at each decision point. That is a few hundred calls per duel at milliseconds each. Run it in a low-priority queue after archiving, beside the notation export. Store a sparse series of about 1–3 KB per game. | The value must be calibrated before it can read as a probability (fit it against archived outcomes). Players will treat it as truth. |
| E | "The bot would have played X" | At a chosen decision, the bot's move beside the move played, and how much the read changed | As D, plus one `decide` on each alternative's resulting state. Ranked alternatives need a new worker mode that returns the top-k logits (a small Rust change and protocol version). | The bot sees the full snapshot, including hidden cards. Suggestions must be computed from the seat's own view or labelled as hindsight. |
| F | What-if sandbox | Branch from any position and play on against the bot | Live bot sessions per user | Ambitious. Moves into training-tool territory. |

## Recommendation

**Ship B first. Then build D and E for developers before players see them.**

B is the only option that is both new and certain. Match stats already shows how often each number came up. It cannot say whether a player was unlucky *given where they built*. B answers that exactly, and the same data gives the production curve that a position-strength graph would otherwise have to estimate. It needs no new dependency, server work or storage, and it reuses the replay's seek axis.

D and E are the real "analysis engine" and should follow. Most of the plumbing exists: deterministic frames, a deterministic bot, and a value head already on the wire. The work is in calibration and fairness (hidden information), not in compute. Use them first in the existing developer decision-review tool. It needs them anyway, and it is the safest place to learn whether the value is trustworthy.

## The first version (B) in the post-game flow

Nothing changes in the order of things: result card → Match stats → replay. The replay stays its own panel.

- **Match stats** gains a *Dice luck* card. For each seat it shows cards received against cards expected, the difference in cards, and what the robber cost. Two new key moments have Watch links: the swing roll and the costliest robber.
- **Replay panel**: the chart disclosure becomes *Match charts*, with a segmented control: Score · Dice luck · Production. All three share the seek-by-chart interaction. On a phone the same control sits in the replay tray.

The [design proposal canvas](https://claude.ai/artifact/Rq1dfrKJWX9hUy8stY4C9q) shows both surfaces on desktop and phone, plus the later "bot's read" idea. It is private to David until he shares it.

## Prototype (on this branch)

- `lib/replays/deriveProductionAnalysis.js`
  - `getExpectedProduction(core, board)` prices a position: the sum over the ten producing totals of P(total) × the cards the engine would hand out.
  - `deriveProductionAnalysis({ frames, timeline })` walks the public log. At each roll it reads the position *before* the roll, and records rate, actual cards, luck so far and robber cost per seat. Every roll and robber placement is linked to its replay event.
  - `selectAnalysisMoments(analysis)` picks the swing roll and the costliest robber.
  - Tests are in `lib/replays/__tests__/deriveProductionAnalysis.test.js`, including a complete-game cross-check: across the 2,437-move example game, the engine-priced income matches the logged dice income exactly.
- `app/_features/replay/components/ReplayAnalysisChart.jsx` draws the Dice luck and Production chart modes, seekable like the score chart. The chart data helper has tests.
- `ReplayPanel` takes an optional `analysis` prop. Without it the panel is unchanged.
- Dev routes:
  - `/dev/analysis` shows the bundled complete game with analysis on (`?analysis=0` for today's panel).
  - `/dev/replay-import/<game>?analysis=1` shows a local capture with analysis on.

Match stats is **not** changed in the prototype. Its Dice luck card exists only in the design proposal.

## Decisions taken while David was away

1. **Luck is dice only.** It is cards received from production rolls minus the cards expected from the position at that moment. Steals, monopolies and trades are play, not luck.
2. **Sevens count.** A 7 pays nobody, so expected cards per roll already include the 6/36 chance of nothing. A game with many sevens makes every seat "unlucky". That is true and worth seeing: the example game rolled 184 sevens against 159 expected.
3. **Expected cards use the engine's rule**, including robber blocking, cities and finite-bank shortages, so luck can never come from a rules mismatch.
4. **The swing roll** is the roll with the largest gap between the seat it favoured most and the seat it favoured least, each measured as cards received minus that seat's rate. Ties keep the earlier roll. This one is open for David (see `selectAnalysisMoments`).
5. **Robber cost** is expected cards lost while the robber stands on a tile, summed over the rolls until it moves. It is credited to the seat that placed it. The initial desert robber has no placer and counts toward nobody's "costliest robber".
6. **The prototype computes in the viewer** and is gated to dev surfaces. Nothing is stored.

## Open questions

1. Name: "Dice luck" (chosen, because it says what is measured) or plain "Luck"?
2. Should the luck card show cards only, or also a plain-language verdict ("about 4 cards luckier than expected")?
3. For D and E: is hindsight analysis acceptable (the bot sees hidden hands), or must suggestions use the seat's own view? This decides whether the worker needs a masked-snapshot mode.
4. Should B's numbers also appear live during a game? The current recommendation is post-game only, to avoid nudging play.
5. For D: run analysis at archive time for every game, or on demand when someone opens it? On demand saves compute but adds a wait.

## Technical plan for D and E (not started)

1. Keep `value` in `settleGraphV2BotManager.js` (it is already validated) and expose a `evaluate(state)` helper on the client that sends a normal `decide` request and ignores `plannedMoves`.
2. Add an analysis job after archiving. Rebuild native frames with `buildReplayFrames`. For each frame where a seat must act, call `decide`, record `{eventIndex, seat, value, plannedMove}`, and flip the sign to one fixed seat's perspective.
3. Calibrate with a logistic fit of value against final result over archived and self-play games. Store the fit's version with each series.
4. Store the series in `annotations.analysis` of the notation record, or in a new column. Version it with the model hash from `BOT_MODELS.md`.
5. For E, add a `decide` mode that returns the top-k legal actions with logits. Bump the protocol version, because unknown modes fail closed.

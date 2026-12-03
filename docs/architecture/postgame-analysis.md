# Post-game analysis: options and first version

Status: proposal plus a dev-only prototype (December 2026). Nothing here ships to players yet.

David's read (3 December): keep the *Dice luck* card and the production graph, and design the bigger idea next, an **analysis board**: step through a replay with SettleGraph's opinion beside each move, as with Stockfish in chess. That design and its technical plan are in [Analysis board](#analysis-board) below.

The aim is a way to study a finished match: not only what happened (Match stats already covers that) but whether it went well, where it turned, and what better play would have looked like.

## What we can build on

| Piece | Where | What it gives analysis |
|---|---|---|
| Replay frames | `lib/server/replays/buildReplayFrames.js`, `lib/replays/notationReplay.js` | Full state at every step. Archive rebuilds rerun every logged action through the real reducer, so they are deterministic and verified against `_stateID`. Compact notation (HAN) records rebuild a reduced state in the viewer. |
| Engine rules | `game-core` (`applyResourceDistribution` and the rest) | Any "what would this roll have paid" question can be answered by the rules themselves, not by a reimplementation. |
| Match stats | `lib/replays/deriveMatchStats.js`, `MatchStatsSheet.jsx` | Points by turn, dice against the expected histogram, cards from dice, robber counts and blocked cards, dev-card tracks, key moments with "Watch" links into the replay. |
| Replay panel | `ReplayPanel.jsx`, `ReplayScoreChart.jsx` | Seekable timeline, the "Score over time" chart and the seek-by-chart interaction. |
| SettleGraph bot | `native/settlegraph`, `server/bots/SettleGraphV2Client.js` | A Rust worker. `decide` takes a full boardgame.io snapshot and returns `plannedMoves` **and a `value` in [-1, 1]** for the side to move. It is deterministic: one network pass, then argmax, with no search. The JS client currently discards `value` (`settleGraphV2BotManager.js:60`). The 299 action logits stay inside the worker. The value is **not calibrated** as a win probability. The worker is given the full snapshot, but its observation (`obs_v2.rs`) encodes only what the acting seat could know: the opponent's hidden development cards are not visible, and their resources are counted from the bank, as any player could. |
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
| E | "The bot would have played X" | At a chosen decision, the bot's move beside the move played, and how much the read changed | As D, plus one `decide` on each alternative's resulting state. Ranked alternatives need a new worker mode that returns the top-k logits (a small Rust change and protocol version). | The bot's observation is already the seat's own view (hidden development cards are not encoded), so suggestions are fair, not hindsight. |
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
7. **Duels are priced with balanced dice.** Duels draw from a 36-card deck with recent-roll and seven balancing (`DUEL_RULESET.diceMode = "balanced"`), so fair 2d6 odds would misstate luck. The replay masks the deck, but the deck is a function of the public rolls. The analysis rebuilds it roll by roll with two engine helpers, `getBalancedDiceOdds` and `recordBalancedDiceRoll` (`game-core/src/rules/balancedDice.ts`), and prices each roll with the odds it was actually drawn at. A test draws 120 rolls and checks that the rebuilt deck and its odds match the real draws exactly. A record whose rolls no single deck could produce falls back to fair odds and reports `diceOdds: "mixed"`. Notation (HAN) records do not say which dice were used, so they are priced fair. The Match stats *Dice* histogram still draws fair-dice expectations for duels; that is a separate fix.

## Open questions

1. Name: "Dice luck" (chosen, because it says what is measured) or plain "Luck"?
2. Should the luck card show cards only, or also a plain-language verdict ("about 4 cards luckier than expected")?
3. ~~For D and E: is hindsight analysis acceptable?~~ Settled: the worker's observation is already the seat's own view, so no masked-snapshot mode is needed.
4. Should B's numbers also appear live during a game? The current recommendation is post-game only, to avoid nudging play.
5. For D: run analysis at archive time for every game, or on demand when someone opens it? On demand saves compute but adds a wait.

## Technical plan for D and E (not started)

1. Keep `value` in `settleGraphV2BotManager.js` (it is already validated) and expose a `evaluate(state)` helper on the client that sends a normal `decide` request and ignores `plannedMoves`.
2. Add an analysis job after archiving. Rebuild native frames with `buildReplayFrames`. For each frame where a seat must act, call `decide`, record `{eventIndex, seat, value, plannedMove}`, and flip the sign to one fixed seat's perspective.
3. Calibrate with a logistic fit of value against final result over archived and self-play games. Store the fit's version with each series.
4. Store the series in `annotations.analysis` of the notation record, or in a new column. Version it with the model hash from `BOT_MODELS.md`.
5. For E, add the `analyse` worker mode described under [Analysis board](#analysis-board).

## Analysis board

The chess model: pick any moment in the replay and see what the engine thinks of the position, what it would play, and how the move actually played compares. For SettleHex that means SettleGraph beside the replay.

The [design canvas](https://claude.ai/artifact/Rq1dfrKJWX9hUy8stY4C9q) has a desktop and a phone artboard (bottom row). Both are interactive: they step through an opening (four placements), a robber move and a build decision. The heatmap on those two artboards is a pip-count stand-in. A third artboard, *Real · SettleGraph 009 on an opening*, shows the real thing: the worker's `analyse` output for the four opening placements of a seeded bot-vs-bot duel.

### What players see

It is a switch in the replay panel, *SettleGraph analysis*, not a new screen. The replay stays its own panel; on a phone the controls sit in the replay tray.

- **Read bar.** A chess-style bar beside the board (under it on a phone): who SettleGraph thinks is ahead, in words ("Even", "Wren slightly ahead") with the raw number beside. Until the value is calibrated it is a lean, not a win chance, and it must never be labelled as a percentage.
- **Its top choices.** The three moves it rates highest for the side to move, with its probability for each. Selecting one previews it on the board.
- **Board heatmap.** For placement decisions, a circle on every legal spot, sized by how much SettleGraph likes it, numbered 1–3 for the top three. "Where would it settle on an open board" is the first frame of every game. The robber gets the same treatment on tiles.
- **Played.** The move actually made: where it ranked, its probability, and a verdict: *SettleGraph's choice*, *Close to its choice*, *Inaccuracy* or *Mistake*.
- **Bot's read** joins *Match charts* as a fourth chart: the read over the whole match, with turning points marked (the old option D).

### How it works

| Need | Source |
|---|---|
| Position | Native boardgame.io frames from `buildReplayFrames`. HAN states are too reduced for the worker. |
| Read | The value head, which `decide` already returns. It is from the side to move's point of view; flip the sign when the other seat is to move to keep one fixed perspective. Each side's read uses only what that side could see, so consecutive reads come from two different information sets. That is honest, but it means the bar can move when the turn passes even though nothing happened. |
| Top choices and heatmap | A new worker request, `analyse`, beside `decide`. `DecisionEngine::choose_game` already fills all 299 logits and keeps only the argmax. `analyse` would softmax the logits over the legal mask and return every legal action's probability, plus website plans (`plan_for_action`) for the top k. The 299-action codec maps straight onto the board: settlements are actions 0–53 (one per spot), cities 54–107, roads 108–179 and robber tiles 180–198, so a heatmap is a lookup, not a search. A discard is a sequence of single-card choices, so `analyse` would rank only its first card. |
| Verdict | The drop in the mover's read between SettleGraph's choice and the move played. That needs the value of each resulting position: one extra `decide` per compared move. Moves with a hidden outcome (buying a development card, a steal) and moves before a roll have no single resulting position; compare them by policy probability only, or skip the verdict. |

Thresholds for the verdicts are placeholders until there is a calibration. Proposed starting point: under 0.03 is *close*, under 0.10 an *inaccuracy*, above that a *mistake*.

### Serving it (built: precomputed after archiving)

David chose to precompute rather than ask the server move by move, because the sweep is cheap and it keeps the board a front-end feature of the replay.

- **When.** After a match is archived, the game server queues it. One game is analysed at a time, in a worker thread with its own SettleGraph process, so it can never slow live bots or the game loop. The queue holds 32 games and drops beyond that; a dropped or failed game simply has no analysis.
- **What is stored.** `archived_match_replays.analysis_json` (migration 0010), format `settlehex-analysis` version 1. One entry per player decision: native frame, notation frame, seat, value (side to move), legal move count, top five choices with their website moves, the played move's rank and probability, and the probability of every settlement spot and robber tile when those are legal. `analysis_status` is `not-recorded`, `ready` or `unavailable` with a fixed error code.
- **Fair by construction.** Only finished, archived games are analysed. There is no request path at all, so it cannot be used during a game.
- **Delivery.** `buildArchivedReplayPayload` adds `analysis` to the replay payload, keyed to the frames that replay shows (`selectReplayAnalysis` in `lib/replays/replayAnalysis.js`). Compact replays use the notation frame, legacy replays the native frame.
- **Board ids.** The compact replay rebuilds the board from the notation record and numbers its nodes (and so its roads) by sorted vertex name, not as the game did. Tiles keep their ids. The job therefore also stores `notationBoard`, the game's node and tile ids in the compact replay's numbering, matched by tile position and corner (`mapBoardIds`). `selectReplayAnalysis` rewrites spots, robber tiles and move arguments with it, and sends no analysis to a compact replay without it.
- **Measured.** A whole 219-move bot duel: 217 positions in about 2.4 seconds, including starting the thread and loading the model. Stored JSON about 68 KB; the replay's share is about 7 KB gzipped.
- **Switch.** `SETTLEHEX_POSTGAME_ANALYSIS_ENABLED=1` on the game server, which also needs the SettleGraph worker and a selected model. Off by default and not set in any deployment.
- **Not covered.** Games archived before this ship have no analysis; a backfill script would queue them. A discard is ranked one card at a time, so a discard position has a read but no "played" rank.

### The worker's `analyse` mode (built)

`{"id", "mode": "analyse", "playerId", "state"}` takes the same full snapshot as `decide`. It answers with `value` (side to move), `legalActionCount`, and `actions`: every legal action as `{actionId, probability, plannedMoves}`, most likely first. `probability` is the policy's softmax over the legal actions only. `plannedMoves` is the website move the action maps to, so the board never needs the native codec: a settlement spot is the `placeSettlement` argument. It is `null` only for a single discard card, which the website accepts only as a whole discard.

- `DecisionEngine::analyse` and `rank_legal_actions` in `native/settlegraph/src/decision.rs`. The ranking breaks ties by lower action id, like `select_highest_legal`, so the first action is always what `decide` plays.
- Health now lists `modes`. `SettleGraphV2Client.analyse()` refuses a worker that does not list `analyse` (an older build), and checks model identity, state id and the shape of the answer.
- Tests: a model-free ranking test; an ignored test against checkpoint 009 (`SETTLEHEX_INCUMBENT_009_MODEL`) that checks `analyse` and `decide` agree on value, first action and plan, on an open board and mid-game; client tests with a stub worker. A probe over a whole bot-vs-bot duel also found `analyse`'s first action equal to `decide`'s at all 244 positions.
- The post-archive analysis job calls it. Bot play is unchanged: `decide` is untouched, and the existing end-to-end bot test passes against the new build.

### Order of work

1. ~~`analyse` mode in the worker~~ Done on this branch (see below).
2. ~~Precompute the analysis after archiving and send it with the replay~~ Done on this branch (see *Serving it*).
3. ~~Wire the panel switch, read bar, top choices and heatmap into the replay~~ Done on this branch (see *In the replay*).
4. Calibrate the read against archived and self-play outcomes before players see numbers.

### In the replay (built)

All of it draws on the existing replay: no new board, no new screen.

- **Panel.** A *SettleGraph analysis* section under the step controls of the existing replay panel (desktop) and replay tray (phone), shown only when the payload carries analysis. It has the switch, the read bar in the players' colours with a phrase ("Even", "Leans Wren", "Favours Ash"), the top five choices in words ("Settlement on 6 Brick · 9 Wheat · 4 Ore", "Robber to 9 Wheat") with probabilities, and *Played next*: the move actually made, its rank out of the legal moves, its probability and a verdict. Selecting a choice picks it out on the board and dims the rest; moving on clears it. A discard position shows the read and says there is no whole move to suggest.
- **Board.** `ReplayAnalysisOverlay` (in `app/_features/game/board/`), one non-interactive SVG layer drawn with the board's own geometry: a circle on each settlement spot of at least 1%, sized by probability; robber tiles tinted with their percentage; the top three numbered (spots, roads as lines, tiles); and the move played next ringed in amber, dashed.
- **View.** `app/_features/replay/settleGraphAnalysisView.js` turns a stored position into all of the above. A position belongs to the frame *before* the decision, so the ring shows what is about to be played; a played move outside the top five is found from the next frame's board.
- **Verdicts (placeholder).** By policy probability against the bot's top choice: rank 1 is *the bot's choice*; at least half its probability is *close*; at least a tenth is *considered*; below that, *rarely played*. `getPlayedVerdict` is the one place to change them.
- **Dev surface.** `/dev/analysis` replays a SettleGraph duel with its analysis (`app/_features/dev/fixtures/analysedBotDuel.json`, regenerated by `scripts/bots/make-analysed-duel-fixture.mjs`). Seat 1 plays the bot's 4th choice at settlements and robber moves, so there are misses to look at. `?analysis=0` shows today's replay.
- **Defaults.** The switch starts off for players; the dev route turns it on.
- **Not yet.** *Bot's read* as a Match charts mode; a compact read in the phone dock (the open tray covers most of the board); calibration.

### Open questions

1. Verdict names: *Inaccuracy* and *Mistake* are chess words and may read as harsh for a dice game. Alternatives: *Slip* and *Costly*, or no verdicts until the read is calibrated.
2. Should the board show only the top three, or the full heatmap (as drawn)? The full map teaches more; the top three are quieter.
3. Should the read bar be visible by default, or only with the switch on? It is the most eye-catching part and the least trustworthy until calibrated.


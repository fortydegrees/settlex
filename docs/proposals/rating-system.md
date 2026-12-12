# Rating system decision memo

David approved the rules on 3 December 2026. Migration
`0014_duel_ratings.sql` and the match archive implement them. The shared
calculation lives in `game-core/src/rating/`, with compatibility exports and
the reference tests in `lib/shared/rating/`.

- `glicko2.ts`: the rating maths, per-game duel updates, result-card previews,
  provisional status and display formatting.
- `ratedGames.ts`: which games are rated (`classifyRatedGame`), a replay that
  rebuilds ratings from archived games (`replayRatings`, for re-tuning) and
  leaderboard eligibility and ranking (`buildLeaderboard`).

Designs for the leaderboard, profile and result card are in the review canvas
(private artifact `8e26230b-ef04-4fa1-a177-86c82cc3427a`,
https://claude.ai/artifact/JZ5qNUvhnjPCUTYmct89WZ), which also carries a
one-page summary of this memo.

The leaderboard page uses the page kit's `DataList`. The player's row gets the
kit's `currentTag` ("You"). When that row is outside the loaded rows, a copy is
pinned at the top as a "Your place" group (`groupBy`). With Load more, the real
row can load in later while the pinned copy is still shown. Once the player's
row is among the loaded rows, drop the pinned group. Otherwise the same row
appears twice, with the same `rowKey` and two rows marked `aria-current`. If
the copy has to stay, give it its own key (such as `pinned-${id}`) and keep
`currentKey` on only one of the two rows.

## The short version

Use **Glicko-2, updated after every game** (the Lichess approach), on
**human-versus-human duel games only**, with these starting parameters:

| Parameter | Start value | Why |
|---|---|---|
| Initial rating | 1500 | Conventional midpoint; only differences matter |
| Initial deviation (RD) | 250 | Catan's skill spread is narrow; see [Starting deviation](#starting-deviation) |
| Initial volatility (σ) | 0.06 | Glickman's default |
| τ (volatility constraint) | 0.5 | Middle of Glickman's 0.3–1.2 range; Catan's dice make streaks common, so keep volatility from overreacting |
| Rating period | 1 day | Only drives how fast RD grows while a player is away |
| RD bounds | 45 to 250 | Floor stops ratings freezing for daily players |
| Volatility cap | 0.1 | A safeguard only: with one game per update, volatility barely moves (still 0.060 after 300 games, streaks included), so the cap almost never applies |
| Provisional while | RD > 110 | About 9 games against settled players |
| Leaderboard requires | claimed account, not provisional, a rated game in the last 30 days | Keeps the board honest while the player base is small |

Show ratings as whole numbers, with a `?` while provisional (`1500?`). On the
result card, show the new rating and signed change together beneath each
player's name (`1607? +107`). Show provisional progress on the profile and
in the player's place on the leaderboard.

Rated games are public matchmaking duels only. Lobby games (custom games and
Play a Friend) and bot games never count, for now. Ratings
start fresh at launch.

## Before rating integration

Investigated on `design/interaction-grammar@7f26e4ab`.

- **No rating, ranking or leaderboard code anywhere.** The public profile
  (`lib/server/profiles/getPublicProfile.js`) counts wins and losses over
  every archived game, bots included.
- **Archives** (`lib/server/db/sql/0001_accounts_archive.sql`):
  `archived_matches` has `finished_at`, `ruleset_id`, `board_source_id`,
  `player_count`, `winner_account_id`, `winner_seat_id`.
  `archived_match_players` has one row per seat with `participant_type`
  (`human` or `bot`), `account_id`, `bot_key`, username/avatar snapshots and
  `result` (`win` or `loss`). Archiving happens only when the game reaches
  `ctx.gameover` (`server/archive/archiveFinishedMatch.js`), so every archive
  has a winner. **There are no draws** in the rules.
- **End reasons** are `victoryPoints`, `Resignation`, `Disconnect Forfeit` and
  `AFK Forfeit` (`lib/game-runtime/moves/gameOver.js`). The reason is **not a
  column**: it is only inside `archived_match_replays.final_state_json`
  (`G.core.gameOver.reason`). So is the board (`G.core.buildingsByNodeId`),
  which says whether anyone had placed a settlement: what the "aborted" rule
  needs.
- **Match kind is not archived.** Friend challenges (`matchKind:
  "friend_challenge"`), bot games (`matchKind: "bot_game"`), unlisted LLM duels
  and development scenarios (`devScenarioState`) are marked only in the live
  match's `metadata.setupData`, which the archive does not keep. Bot games can
  still be recognised from `participant_type`; friend versus public matchmaking
  cannot.
- **Accounts** are `guest` or `claimed` (`accounts.status`). Guests can play;
  they are real accounts with stable ids for as long as the browser keeps them.
- **Bots**: one standard bot (`settlegraph-v2`) plus unlisted hosted-LLM seats.
- **Modes**: `duel` (2 players, the only live mode) and `standard-3p/4p`
  (defined, unused: the game is 1v1-only by design).
- **Timers**: 45 s turn timer with bonuses; idle and disconnect forfeits end
  the game for the absent player.

## The candidates

### Simple win-rate or points ladder

Rank by wins, win percentage or "+3 for a win, −1 for a loss".

- *Small player base*: easy to explain, but ignores who you beat. One strong
  player beating the same two friends looks identical to beating the best.
- *New players*: a 1–0 player tops a win-percentage table; needs a minimum game
  count, which hides most players when there are few games.
- *Inactivity*: nothing decays; a points ladder rewards volume over skill.
- *Bots*: farmable unless excluded.
- *Resignations*: just a loss.
- *Seasons*: natural fit; reset the counter.
- **Verdict**: fine as a secondary stat (it already exists on profiles), not as
  a skill rating.

### Elo

One number per player; after each game move it by `K × (score − expected)`.

- *Small player base*: works, but a single fixed K is either too jumpy for
  established players or too slow for new ones.
- *New players*: needs bolt-on rules (higher K for the first N games, a
  "provisional" flag by game count). Everyone starts at 1500 and drags their
  first opponents with them.
- *Inactivity*: no notion of "we are less sure now"; a player returning after
  six months is treated as precisely known.
- *Bots*: can anchor the scale at a fixed bot rating, but bot games inflate or
  deflate the pool.
- *Resignations/disconnects*: just a loss.
- *Seasons*: hard reset loses everything; soft reset is ad hoc.
- **Verdict**: the simplest honest option. Everything we would bolt on to make
  it behave is what Glicko-2 gives us by design.

### Glicko-2 (recommended)

Each player has a rating, a rating deviation (RD: how sure we are) and a
volatility (how erratic their results are). Ratings move more when either
player's RD is high and less when both are well known.

- *Small player base*: the best of the four. RD tells us honestly how little a
  handful of games proves, and new or returning players move quickly without
  shaking established ratings.
- *New players*: start at a high RD (250 here) and settle by themselves. "Provisional" is a
  principled threshold (RD > 110) rather than an arbitrary game count. Beating a
  provisional player moves an established rating very little.
- *Inactivity*: RD grows with time away (by `σ² × days`), up to the starting
  RD, so a returning player re-settles quickly. Their first game back is rated
  from that capped RD, so a long absence never makes them move more than a
  newcomer would. The rating itself never decays, so nobody is punished for
  taking a break; the leaderboard simply hides inactive players.
- *Bots*: as with Elo, either excluded or given a fixed anchor rating.
- *Resignations/disconnects*: just results; see the policy below.
- *Seasons*: a soft reset is natural: raise everyone's RD at the start of a
  season and let ratings re-settle within a few games, keeping the history.
- *Per-game updates*: Glickman designed it for batched "rating periods". Like
  Lichess, we treat every game as its own period and use the elapsed time since
  the player's last rated game as a fractional number of periods. Players get
  an immediate, explainable rating change on the result card.
- *Cost*: a page of maths, deterministic, no dependencies. Implemented and
  tested in `lib/shared/rating/glicko2.ts` against Glickman's worked example.

### TrueSkill-style (TrueSkill, OpenSkill/Weng-Lin)

Bayesian skill with mean and uncertainty, built for many players and teams.

- For a 1v1 game it behaves much like Glicko-2 with fewer well-known knobs.
- TrueSkill itself is patented and trademarked by Microsoft; OpenSkill is an
  open equivalent.
- Its real advantage, ranking 3–4 player free-for-alls, does not apply while
  SettleHex is 1v1-only.
- **Verdict**: revisit only if standard 3–4 player games become a rated mode.
  The data model below (rating + deviation per player) would carry over.

## Policy recommendations

### Which games are rated

A game is rated when **all** of these hold (implemented as
`classifyRatedGame` in the module):

1. Mode is `duel` with exactly two seats.
2. Both seats are humans with account ids, and the two accounts differ.
3. The game has a winner (always true for archives today).
4. It was not **aborted**: a resignation, disconnect or AFK forfeit before
   anyone has placed a settlement is unrated. Once a settlement is on the
   board, every ending counts, including leaving during the rest of the
   opening.
5. It came from public matchmaking. Lobby games, bot games and development
   scenarios never count.

### Resignations, disconnects and AFK

Once a settlement is on the board, **all three are ordinary losses** for the player
who left and ordinary wins for the opponent, with no extra penalty. This is
what Lichess and chess.com do, and it is the only rule that cannot be gamed by
leaving a losing position. Repeated abandoning is a conduct problem for a
separate system (cooldowns, matchmaking penalties), not a rating problem.

The aborted rule protects players from matchmaking glitches and from opponents
who never show up: if the game ends before anyone has placed a settlement,
nobody's rating moves. It stops there on purpose (David, 3 December 2026): a
player who has seen the opponent's opening settlement and leaves takes an
ordinary loss. The count comes from the final state when the game is rated
(`G.core.buildingsByNodeId`), so it needs no archive column.

### Guests

Updated 11 December 2026. New ranked seats require a signed-in account.
Existing guest results and ratings still transfer when the player signs up.

The original launch decision was to rate guests the same as claimed accounts so that a claimed player's games
against guests still count, but **list only claimed accounts on the
leaderboard**. Claiming a guest account keeps its rating. The smurfing risk
(farming throwaway guests) is small with Glicko-2, because beating a new player
at RD 250 is worth little to an established rating.

### Bots (decided: unrated)

Bot games never change a rating. Profiles keep a separate "vs bots" record.
(The alternative, a bot pinned at a fixed anchor rating, would fill the board
faster but invites farming and needs re-measuring whenever the bot changes.)

### Lobby games and Play a Friend (decided: unrated for now)

Public matchmaking is always rated. Lobby games (the lobbies thread's custom
games, which now include Play a Friend) are **never rated for now** (David, 3
December 2026). That keeps custom rules, friendly rematches and win-trading
out of the ratings, and the lobbies thread needs no Rated switch.

If a rated option comes back later, the earlier proposal still fits:

- Offer Rated only with the **Duel preset**. Changing points to win, dice,
  discard limit, board or first player turns it off, because those games are
  not comparable. A turn timer of fast, standard or long is fine; "off" is
  not, since the idle forfeit is what stops a rated game stalling forever.
- Everyone sees the setting in the lobby before readying up.
- Watch for two accounts trading wins in repeated pairings.

Adding it back means a rated flag on the archived match and one rule in
`classifyRatedGame`.

### Seasons and resets

**No seasons at launch.** With a small player base every reset throws away the
little evidence we have. When there are enough players to want seasons, keep
one continuous Glicko-2 rating and make a season a view: season games, season
peak, and an RD bump at season start so ratings re-settle quickly. The
leaderboard can then offer "All time" and "This season" without two rating
systems.

### Seat order

Seat 0 moves first, which may be worth something in Catan. Glicko-2 can absorb
a first-move advantage as a rating handicap, but we should **measure it from
the archives first** (seat-0 win rate across human duels) and add it only if
it is clearly above noise.

## Launch data (decided: fresh start, two new archive columns, a rating_changes table)

Ratings **start fresh at launch**; old archives are not replayed. Before
ratings ship, the archive gains two columns filled when a game is archived
(approved by David):

- `match_kind`: `public`, `lobby`, `bot_game` or `scenario`, from the live
  match's `setupData.matchKind`. Games started from a lobby already set it to
  `lobby`, along with `setupData.lobbyId` (`buildLobbyGameSetupData` in
  `lib/shared/lobbySettings.js` on the lobbies branch).
- `end_reason`: `victoryPoints`, `Resignation`, `Disconnect Forfeit` or
  `AFK Forfeit`, from the final state.

A `rating_changes` table is **approved** (David, 3 December 2026). It holds one row
per player per rated game: the archived match, the account, and rating, RD and
volatility before and after. The result card, the profile trend and the
leaderboard's 30-day change read from it instead of recomputing. Its rows are
what `replayRatings` returns as `RatingChange`.

Sequencing: the lobbies branch adds migration `0010_lobbies.sql` and the
profiles branch changes `archiveFinishedMatch` (it now stores when play
started). The archive columns and the `rating_changes` table should be added
after both merge, in the next migration, so they do not collide.

## How the numbers behave

Measured with the module at the default parameters (the tests pin these):

- Two new players (1500, RD 250): **+107 / −107**. Ratings move a lot until RD
  comes down. (At RD 350 this was ±162.)
- Two settled players at 1500, RD 60: **+10 / −10**.
- A settled 1500 player meets a newcomer: the settled player moves **8 points**
  either way; the newcomer moves **118**.
- A newcomer stops being provisional (RD ≤ 110) after **9 games** against
  settled players.
- Steady play: someone playing ten games a day sits at the RD floor (45);
  someone playing once a week settles around RD 97.
- Time away, from RD 60: 7 days → 66, 30 days → 83, 90 days → 116
  (provisional again), a year → 208.

The one-day rating period is the lever for that last line. A longer period
(Lichess uses about 4.7 days) keeps returning players settled for longer; a
shorter one makes them re-prove themselves sooner. With a small, casual player
base, one day seems right: a player back after three months gets a few
quick-moving games instead of being frozen at an old number.

Catan has more luck than chess, so the scale will be narrower: expect most
players within a few hundred points of 1500 and upsets to be common. That is
correct behaviour, not a tuning problem. Once enough human games exist,
replaying the archives with a few τ values and comparing prediction accuracy
(log loss) is the honest way to tune.

## Starting deviation

The first draft started players at RD 350, the chess default. David asked
whether the chess-style provisional `?` suits Catan. The display does (see
below), but the starting RD should be lower:

| Starting RD | First game, two new players | New player beats a settled one | Games to settle |
|---|---|---|---|
| 350 | ±162 | +175 / −7 | 10 |
| **250 (adopted)** | **±107** | **+118 / −8** | **9** |
| 200 | ±79 | +86 / −9 | 8 |

Starting RD is the prior: how far from 1500 we expect a newcomer could be.
Chess skill spans well over 1000 points; in a dice game the gap between a
strong and an average player is much smaller, so 350 overstates it, and one
lucky first win would throw a newcomer 160 points. 250 halves the noise from
luck and still lets a genuinely strong newcomer climb quickly. Replaying the
first months of real rated games with 200, 250 and 300 will show which
predicts results best.

## How other games show provisional ratings

- **Lichess** (Glicko-2, the closest model to this proposal) shows `1500?`
  while RD is above 110, and keeps provisional players off its leaderboards.
  The leaderboard also needs 30 rated games, a game in the last week and a
  lower RD.
- **Chess.com** uses Glicko too, but by most accounts shows no provisional
  marker; uncertainty only shows in how far ratings move. New players choose a
  starting level instead of everyone starting at the same number.
- **Backgammon** (FIBS and the sites built on its formula) is the closest
  dice-game analogue. It shows an **experience** count next to the rating
  (total match length played) and magnifies rating changes until a player
  reaches 400 experience. Longer matches also count for more, because they
  contain less luck.

What that suggests for SettleHex: keep the `?` and pair it with a plain
progress line ("6 of about 9 games"), which is the backgammon experience idea
made readable, as the designs already do. Do not hide the number entirely:
players want to see it move. Backgammon's other lesson, that longer games
carry less luck, does not apply while every rated game is a standard duel.

## Decisions

Answered by David on 3 December 2026:

1. **Rating system**: Glicko-2 with per-game updates. ✔
2. **Bot games**: never rated. ✔
3. **Friend and custom games**: lobby games are unrated for now, with no
   Rated switch. ✔ (Earlier answer, a creator opt-in, set aside the same day.)
4. **Backfill**: none; ratings start fresh at launch. ✔
5. **Archive fields**: `match_kind` and `end_reason` approved. ✔
   `rating_changes` table approved. ✔
6. **Leaderboard window**: 30 days. ✔
7. **Provisional display**: `?` until settled, with a progress line. ✔

Changed after the answers: starting RD lowered from 350 to 250 (see above).
During local review on 4 December, David asked for less text on the result
card. Each player's row now pairs the new rating with its change on one line.

Also decided the same day: leaving counts as a loss once any settlement is on
the board; only a forfeit before the first settlement is an abort.

The archive now records each change in the transaction that stores the finished
game. Public matchmaking registers the match ID when creating the room. Only
registered public duels can award points. Existing archives keep their original
history. Result cards use the stored changes for their seats, including when a
player returns to an old result.

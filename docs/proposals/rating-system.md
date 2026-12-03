# Rating system decision memo

Status: **proposal, awaiting David's decision** (3 December 2026). Nothing here
is wired into the game, the server or the database. A pure reference
implementation of the recommendation lives in `lib/shared/rating/` with tests,
so the numbers below can be checked and tuned before anything ships:

- `glicko2.ts`: the rating maths, per-game duel updates, result-card previews,
  provisional status and display formatting.
- `ratedGames.ts`: which games are rated (`classifyRatedGame`), the archive
  replay for backfill (`replayRatings`) and leaderboard eligibility and ranking
  (`buildLeaderboard`).

Designs for the leaderboard, profile and result card are in the review canvas
(private artifact `8e26230b-ef04-4fa1-a177-86c82cc3427a`,
https://claude.ai/artifact/JZ5qNUvhnjPCUTYmct89WZ), which also carries a
one-page summary of this memo.

## The short version

Use **Glicko-2, updated after every game** (the Lichess approach), on
**human-versus-human duel games only**, with these starting parameters:

| Parameter | Start value | Why |
|---|---|---|
| Initial rating | 1500 | Conventional midpoint; only differences matter |
| Initial deviation (RD) | 350 | "We know nothing yet" |
| Initial volatility (σ) | 0.06 | Glickman's default |
| τ (volatility constraint) | 0.5 | Middle of Glickman's 0.3–1.2 range; Catan's dice make streaks common, so keep volatility from overreacting |
| Rating period | 1 day | Only drives how fast RD grows while a player is away |
| RD bounds | 45 to 350 | Floor stops ratings freezing for daily players |
| Volatility cap | 0.1 | Guards against lucky streaks inflating volatility |
| Provisional while | RD > 110 | About 10 games against settled players |
| Leaderboard requires | claimed account, not provisional, a rated game in the last 30 days | Keeps the board honest while the player base is small |

Show ratings as whole numbers, with a `?` while provisional (`1500?`), and show
the change on the result card (`+14`, `−11`).

The two decisions only David can make are at the end: **whether bot and friend
games count**, and **whether to persist two missing archive fields before
launch**.

## What exists today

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
  (`G.core.gameOver.reason`). The final phase (`ctx.phase`: `preGame`,
  `placement`, `main`) is there too, which is what an "aborted" rule needs.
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
- *New players*: start at RD 350 and settle by themselves. "Provisional" is a
  principled threshold (RD > 110) rather than an arbitrary game count. Beating a
  provisional player moves an established rating very little.
- *Inactivity*: RD grows with time away (by `σ² × days`), so a returning player
  re-settles quickly. The rating itself never decays, so nobody is punished for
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
4. It was not **aborted**: a resignation, disconnect or AFK forfeit while the
   game was still in `preGame` or `placement` is unrated. Once the main phase
   starts, every ending counts.
5. The match kind is rated (see the bot and friend questions).
6. It is not a development scenario.

### Resignations, disconnects and AFK

After the placement phase, **all three are ordinary losses** for the player
who left and ordinary wins for the opponent, with no extra penalty. This is
what Lichess and chess.com do, and it is the only rule that cannot be gamed by
leaving a losing position. Repeated abandoning is a conduct problem for a
separate system (cooldowns, matchmaking penalties), not a rating problem.

The aborted rule protects players from matchmaking glitches and from opponents
who never show up: if nobody has placed their opening settlements yet, nobody's
rating moves.

### Guests

Rate guests the same as claimed accounts so that a claimed player's games
against guests still count, but **list only claimed accounts on the
leaderboard**. Claiming a guest account keeps its rating. The smurfing risk
(farming throwaway guests) is small with Glicko-2, because beating a new player
at RD 350 is worth little to an established rating.

### Bots (David decides)

- **Option A (recommended for launch)**: bot games are unrated. The leaderboard
  is about people. Profiles keep a separate "vs bot" record.
- **Option B**: rate bot games with each bot as a fixed anchor (for example
  `settlegraph-v2` pinned at a rating measured from human results, its own RD
  held low). This fills the leaderboard faster when few humans play, but it
  invites farming the bot and needs the bot's strength re-measured whenever it
  changes.

### Friend challenges (David decides)

- **Option A (recommended)**: public matchmaking is rated; friend challenges
  are unrated, as on most sites. Two friends trading wins cannot inflate each
  other, and practice games stay low-stakes.
- **Option B**: rate friend challenges too, perhaps with a "rated" switch on
  the challenge. Useful while the community is small and mostly plays friends.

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

## What can be backfilled

From existing archives, without schema changes:

- Every archived human-versus-human `duel` game, in `finished_at` order, can be
  replayed through the module (`replayRatings`) to produce starting ratings,
  RDs and per-game changes for profiles and trend lines.
- Bot games are identifiable (`participant_type = 'bot'`) and excluded.
- The aborted rule can be applied by reading `final_state_json` for the end
  reason and final phase. Older archives without a reason are treated as a
  normal finish (`victoryPoints`), which is how they were played.

Not backfillable today:

- **Public versus friend matches** and **development scenarios**: not archived.
  If David picks friend option A, either backfill everything as rated once
  (and say so) or start ratings fresh from launch.

Before launch, the archive should gain two columns, filled at archive time:
`match_kind` (public, friend_challenge, bot_game, scenario) and `end_reason`.
A `rating_changes` table (archived match, account, rating/RD/volatility before
and after) would make profile trends and result-card deltas a read, not a
recomputation. These are schema changes, so they are listed here and not made.

## How the numbers behave

Measured with the module at the default parameters (the tests pin these):

- Two new players (1500, RD 350): **+162 / −162**, to 1662 and 1338. Ratings
  move a lot until RD comes down.
- Two settled players at 1500, RD 60: **+10 / −10**.
- A settled 1500 player meets a newcomer: the settled player moves **7 points**
  either way; the newcomer moves **175**.
- A newcomer stops being provisional (RD ≤ 110) after **10 games** against
  settled players, or about **21** if everyone they meet is new too.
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

## Decisions for David

1. **Rating system**: Glicko-2 with per-game updates, as above? (Alternative:
   plain Elo with K 32 for the first 10 games, then 16.)
2. **Bot games**: unrated (A) or anchored (B)?
3. **Friend challenges**: unrated (A) or rated, possibly opt-in (B)?
4. **Backfill**: replay all existing human duels, or start fresh at launch?
5. **Archive fields**: approve adding `match_kind`, `end_reason` and a
   `rating_changes` table before ratings ship?
6. **Leaderboard eligibility**: claimed, not provisional and active in the last
   30 days. Is 30 days right for the current player count?
7. **Show ratings to provisional players?** Proposed: yes, with `?`; they do
   not appear on the leaderboard until settled.

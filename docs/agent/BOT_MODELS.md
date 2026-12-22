# Selecting the Play vs Bot model

Current release metadata selects SettleGraph 009, SHA-256 `d87d121a332766667fb65481593472ba937c35386c2cc3478a654127115ecccf`, with V3 observations and direct legal-greedy play. The native runtime supports normal 64/128/16 and wide 128/256/32 families. 008 is the immediate rollback identity at SHA-256 `d3896b710bd8d90ad98838ca89aa298800039c73efaff0fbb5a2435ac21f7e35`. These are serving identities, not playing-strength or study-qualification claims. See [native provenance](../../native/settlegraph/PROVENANCE.md) for source revisions and schema.

A compatible checkpoint upgrade changes the model store, not app source. The store contains retained `models/007/model.ctnn`, `models/008/model.ctnn` and current `models/009/model.ctnn`, `current.json` and `previous.json`. Current selection records checkpoint/name, expected SHA-256, supported observation/action contract and relative model path. Models are external to Git and images.

The web server uses the selected name for new matches. The game server passes the selected model path/hash to the native worker; worker startup verifies bytes, format and embedded probe, and the client pins identity across decisions and restarts. Neither server hot-reloads selection; restart both after switching. Existing match labels are historical snapshots; an active match may resume with the new policy after restart, as with an app release.

## SettleGraph move timing

The live game server spaces SettleGraph moves using the [opening and effect timings](../../server/timers/settleGraphPacing.js). At 0.3 pace the bot waits 4.5 s and 2.25 s for its settlements, 1.05 s before a normal roll and 1.275 s between ordinary builds. The roll pause includes the animation and lasts 2.25 s without a payout or 5.25 s with one.

`SETTLEHEX_BOT_MOVE_DELAY_MS` sets the minimum pause (450 ms by default). A shared discard deadline can shorten it. Set it to `0` to skip delays in local testing.

Hosted LLM seats keep the fixed delay. Headless duels, analysis and replay run independently of the live bot timer.

## Play a private hosted LLM duel

Start a local SettleHex installation using the [development setup](../getting-started.md#develop-with-node-and-pnpm). Create a guest identity or sign in. In that browser, open `/api/account/me` and copy `account.id`.

Add these settings to the web and game environments. Use the same random seat secret on both processes (`openssl rand -hex 32` generates one). Keep provider API keys in the game-server environment.

```dotenv
SETTLEHEX_BIND_HOST=127.0.0.1
SETTLEHEX_LLM_ACCOUNT_IDS=your-local-account-id
SETTLEHEX_LLM_SEAT_SECRET=replace-with-generated-secret
SETTLEHEX_LLM_OPPONENTS='[{"provider":"openai","model":"gpt-6-luna","displayName":"Luna","reasoningEffort":"low"}]'
```

Start or restart the game server with `OPENAI_API_KEY` exported, and restart the web server. Open **Play vs Bot → Luna**. Choosing the opponent starts an unlisted two-seat duel on the usual duel board. The host provider account pays for model decisions. The allowlist accepts comma-separated account IDs. Use an empty opponent list to turn the feature off. Production servers keep hosted opponents disabled. Run these duels in a local development instance because the standard archive and player profile can expose finished duels and their accepted table talk.

To offer another opponent, append an entry to the JSON array using a model ID your provider account can access and a display name for the picker. OpenAI opponents use the Responses API. Anthropic opponents use the Messages API with `"provider":"anthropic"` and `ANTHROPIC_API_KEY`. Choose a model that supports structured JSON output. The optional OpenAI `reasoningEffort` accepts `low`, `medium` or `high` for models that support the setting.

The server sends a fresh seat view for each decision. For `gpt-6-luna`, `gpt-6.1-terra`, `gpt-6.2-sol` and `gpt-6.2-astra`, it puts an explicit OpenAI prompt-cache breakpoint immediately after the public board and rules. The private hand, current position and choices follow that breakpoint. The model can reuse the same board prefix throughout a game. The tournament trace records the transport profile and the provider's cache-read and cache-write token counts. See the [OpenAI prompt caching guide](https://developers.openai.com/api/docs/guides/prompt-caching).

In protocol v4 each legal maritime trade also shows the resulting stock of the resource given. For example, a seat holding exactly four Wood sees `Trade 4 Wood for 1 Brick (0 Wood left)`. This includes any card received in a same-resource trade. The engine checks subsequent builds against the resulting hand.

Each call includes the board, the seat's position, recent visible events and the last 24 public rolls. The board specifies the production and dice rules. The position includes public finite-bank stock and shortages. During setup, the model selects a settlement node and an attached road from a list of legal sites and directions. At the middle of the snake order, it can choose both consecutive pairs together or leave the second pair for another decision. The server checks each piece against the live board and plays it through the normal turn timer. An interrupted plan or illegal continuation gets a fresh decision at the next choice. A typical first seat can therefore place its four opening pieces in two requests, and the second seat in one.

After the roll, a model can return one to six actions when a legal first move can lead to a continuation. For example, `{"actions":["trade:Wood:Ore","city:12","end"]}` exchanges Wood for one Ore at the seat's current rate, upgrades its settlement at node 12 and ends its turn. The city can be unaffordable when the model proposes the plan. The planning observation lists current port rates and any connected road, settlement or city targets missing from the legal choices solely because the seat cannot pay yet. After a build, usable sites, available pieces and port rates can change. Each step must be legal when executed. The server checks the actual move and resulting game log before using the next step. An unexpected result, an award or an illegal continuation gives the seat another decision. A development-card purchase or play ends the plan.

In protocol v5, when every legal post-roll move ends the turn or resolves a development card, a new request asks for one listed choice and omits planning targets. A legal ending action from an existing plan can still run locally. Dice, robber and development-card stages prompt from the new position when there is a choice. Single legal moves run locally. For a discard, the model can choose any legal combination using five resource counts. The server checks the sum and ownership before playing the move.

Protocol v6 constrains the single-choice response to the exact IDs shown to the seat. Standard menus with the same number of options share a response schema because their IDs are numbered and their labels live in the seat view. A different menu size changes the schema and may affect provider cache reuse. The server checks the returned ID and the live move independently.

Protocol v7 gives each seat a private 400-character note. The model can keep it, replace it in any format, or clear it as its plans change. At each decision the seat receives recent visible events, events it witnessed since its last accepted model move, and up to 24 new public chat messages of 160 characters each. If the event history would exceed the request size limit, the server keeps the newest events and reports how many older events it omitted, including the unread count. The current board, hand, legal choices and note retain their full detail. The seat's note and read position advance together when the selected move is applied. Private notes live in the game server process and are lost if it restarts. Benchmark traces record note use and edits without retaining their text. Players can use the public rolls, production, bank stock and dialogue to infer other hands.

Each decision can carry a public remark of up to 160 characters. The server records it with the accepted first move. Players see it in the Game Log and spectators see it at the corresponding event in the replay. A model may stay silent in competitive play. Add `"tableTalkStyle":"exhibition"` to a hosted opponent profile to invite opening remarks and occasional comments from that seat. Table talk can express intentions and offers in conversation. Only legal game actions change resources.

The game server allows two simultaneous provider requests and up to 120 requests per match per server process. The live request deadline is 20 seconds. OpenAI medium- and high-effort requests allow 4,096 output tokens including reasoning. Low effort allows 1,024. Short decision clocks give the active model at least 30 seconds. A failed or capped call uses the stage's automatic move and logs the reason. These limits bound calls and tokens per request. The price of a match depends on the chosen model. Live invitations and public matchmaking are separate flows. Finished games follow the existing archive and replay rules.

### Comparing controllers

The shared [decision protocol](../../server/bots/llm/protocol.js) prepares the same seat observation, instructions and response schema for either provider and parses the reply. A new text-model adapter can use `prepareModelDecision` and `parseModelDecision`. A local policy can consume the same structured decision through the controller's `requestChoice` adapter. Post-roll action IDs refer to specific sites, edges, cards and resource types, so they retain their meaning as the legal choices change.

Hosted seats share the match request cap equally. With two such seats and the default cap of 120, each can use 60 calls. Token-usage logs record the model key, protocol version, seat and state revision. Interrupted post-roll plans and fallback moves are logged separately.

For a model comparison, pin the source revision, model versions, reasoning settings, rules and budgets. Run both seat orders for each seed. Report wins alongside calls, tokens, timeouts and automatic moves so readers can see how much of each game the model played. A score describes play under those conditions. SettleGraph's native observation and inference path are documented separately.

Run a local seeded comparison against a second hosted model or the historical SettleGraph 004 checkpoint with the headless runner. It uses the game server's bot registration, dispatch and rules. Each seat acts as soon as the preceding move resolves. It skips the website's human-facing turn clocks. Its offline provider deadline defaults to 20 seconds at low effort and 60 seconds at medium or high effort. The local study defaults to 120 requests per hosted seat. A spending or request limit stops the game and records a partial result.

```sh
export DUEL_LEDGER="$PWD/.local/duels/credit.json"
export DUEL_MAX_USD=3
export DUEL_SEAT_CALLS=120
node scripts/bots/run-duel.mjs gpt-6.1-terra gpt-6-luna seed-a .local/duels/terra-first
node scripts/bots/run-duel.mjs gpt-6-luna gpt-6.1-terra seed-a .local/duels/luna-first
```

Set `DUEL_REASONING_EFFORT=medium` for a medium-effort comparison. Pin each seat with `DUEL_PROTOCOLS=v6,v7` for a same-model crossover and swap the protocol order on the same seed. Use `native` for a 004 seat. Append `--table-talk exhibition` to run a spectator match. Keep exhibition results separate from the competitive scores.

Inspect a finished game or follow the moves already written during play with `node scripts/bots/inspect-duel.mjs .local/duels/terra-first`. Add `--json` for structured results. The report includes opening production, scoring builds, end turns that passed up a winning settlement or city at match point, model latency and move attribution. A completed live result is eligible for the pinned comparison when every submitted response identifies the exact requested model and the game used zero automatic fallbacks. The summary keeps the winner and the observed model IDs even when that check fails.

Export a completed game with `node scripts/bots/export-duel-replay.mjs .local/duels/terra-first terra-first.han.json`. Save the file in the directory configured by `SETTLEHEX_LOCAL_REPLAY_DIR` on the development web server, then open `/dev/replay-import` and select the game. The board and Game Log play back together. Selecting a player's remark seeks to the move it accompanied. The export includes the postgame board and hands, public seat names and accepted remarks. Each seat's scratchpad stays private.

The two commands draw on one shared ceiling. Each output directory must be new. Set `DUEL_DEADLINE` to an ISO timestamp to stop starting requests after a given time. The runner reserves credit before calling the provider, reconciles requests with reported usage and retains the reservation for any unmetered failure. The ledger uses conservative Standard rates for the OpenAI models listed in the budget module. Review the rates when using this runner after a price change.

To select `004`, set `SG004_PATH` to the historical checkpoint, `SG004_WORKER` to a compatible native worker and `SG004_SHA` to `203407dd5d79e3f94540f27830205ce8fbbcbe59e503b02923164788f09c6bd0`. All comparison games use the same native-compatible board and port layout. Human vs LLM duels use the ordinary duel port layout. The runner checks the bytes and the worker observation contract before the first move. The trace records each seat's decisions, legal moves, interruptions and applied fallbacks. It includes the acting seat’s private hand and is intended for postgame analysis.

## Local

From this checkout, build the native worker once (again only when runtime code changes):

```sh
cargo build --release --locked --manifest-path native/settlegraph/Cargo.toml
pnpm bot:promote -- --model /absolute/promoted-model.ctnn --checkpoint 009 --sha256 EXPECTED_SHA256
pnpm bot:check
```

The default store is `.local/bot`, ignored by Git and Docker builds. Set `SETTLEHEX_BOT_MODEL_MANIFEST=/absolute/store/current.json` for another store. Both local server processes must use the same selection and these flags:

```sh
export SETTLEHEX_SETTLEGRAPH_V2_ENABLED=1
export NEXT_PUBLIC_SETTLEHEX_SETTLEGRAPH_V2=1
pnpm serve  # game server; run pnpm dev in another shell with the same flags
```

After a selection change restart game/web. Roll back with `pnpm bot:promote -- --rollback`, then restart both. An installed model can also be selected again with its original model path/checkpoint/hash. A checkpoint directory cannot be overwritten with different bytes. Failed validation leaves current.json unchanged; unused candidate bytes may remain in their version directory. A per-store lock prevents simultaneous CLI installations; after a killed installer, verify no installer is running before removing its stale `.promotion-lock` directory.

If no local/external selection exists, `lib/server/bots/bot-model.json` provides bootstrap metadata. The old `SETTLEHEX_SETTLEGRAPH_V2_MODEL` override applies only to that bootstrap. An explicitly configured missing manifest fails startup; it never silently selects a fallback. An external current.json takes precedence over the checked-in release metadata.

## Production: routine model upgrade

After this infrastructure is deployed once, both web and game mount `/srv/settlex-models` read-only at `/opt/settlex/models` and read `/opt/settlex/models/current.json`. Set `SETTLEHEX_BOT_MODELS_DIR` for a different host store. Future compatible weight changes do not rebuild images or change the public release counter.

Upload the approved model to a new staging path on the server. From `/srv/settlex`, with explicit deployment authority:

```sh
bash infra/scripts/promote-bot.sh /absolute/staged-model.ctnn 009 EXPECTED_SHA256
```

The script verifies the existing selection, stops web/game, installs and checks the candidate using the existing game image, atomically changes the selection, and restarts both services without builds. Ordinary mounts stay read-only; only the isolated installer receives write access. If activated-model validation fails, it verifies/restores previous.json and restarts the old selection. The original failure is still reported. Keep the staging model available until activation finishes.

To roll back explicitly, run the same script with the retained prior model file, prior checkpoint and prior expected hash. Serialise production activations; do not run two activation scripts together. After success verify native preflight, the displayed opponent and actual Play vs Bot setup/main-turn behavior. Compatible here means the existing direct CTNN-v2/v3 runtime, topology and 299-action contract; architecture/observation/protocol changes still need a code release.

## Initial provisioning

For a new installation, prepare the external store before starting game/web. The routine activation script above requires an existing verified selection and cannot bootstrap an empty store. With explicit release authority, prepare `.env.prod` with bot serving enabled, choose the approved compatible model/checkpoint and expected SHA-256, and build the game/web images through the standard release workflow. The following example uses the current 009 release identity; obtain its external model separately.

From `/srv/settlex`, create the configured host store with permissions allowing the installer to write and both services to read it. Stage the approved model as `/absolute/staging/model.ctnn`. Use the same absolute store path as the Compose services (`/srv/settlex-models` by default):

```sh
export SETTLEHEX_BOT_MODELS_DIR=/srv/settlex-models
install -d "$SETTLEHEX_BOT_MODELS_DIR"
docker compose --env-file .env.prod -f infra/docker-compose.prod.yml run --rm --no-deps \
  --volume "$SETTLEHEX_BOT_MODELS_DIR:/opt/settlex/models:rw" \
  --volume /absolute/staging:/opt/settlex/candidate:ro \
  game node scripts/bots/promote.mjs \
  --directory /opt/settlex/models --model /opt/settlex/candidate/model.ctnn \
  --checkpoint 009 --sha256 d87d121a332766667fb65481593472ba937c35386c2cc3478a654127115ecccf

docker compose --env-file .env.prod -f infra/docker-compose.prod.yml run --rm --no-deps \
  game node scripts/bots/check-production-bot.mjs --require-enabled
```

The one-off installer overrides the model-store mount as writable; ordinary game/web mounts remain read-only. It verifies the supplied hash and native contract/probe before writing the initial `current.json`. An empty store has no previous selection, so `previous.json` rollback becomes available only after a later successful replacement. If bootstrap fails, leave services stopped and resolve the reported error before activation.

Deploy/start the infrastructure through the approved release workflow, restart both services after selection changes, then verify native preflight and a real selected-model match. Use the thorough release lane for initial Docker/deploy infrastructure changes. These are operator instructions, not authorization to perform production actions. Existing sealed-loader identities remain supported for legacy tools/tests; new compatible selections use the supplied manifest hash. Historical first-adoption/deployment and study-qualification receipts are preserved privately.

# SettleHex Sound Design Guide

Read this before designing, revising, or wiring any game audio. It captures the
shipped sound identity, the working process that produced it, and the lessons
learned, so new cues extend the system instead of reinventing it.

The living reference is the audition artifact ("SettleHex Start Cues",
https://claude.ai/code/artifact/04f03bf5-327c-4752-8c49-97dc41c92fb4) — every
decided cue playable with its rationale, plus parked proposals. Sound-generation recipes and auditions are maintained privately outside this
repository; they are not required to run or customize SettleHex.

The public tree retains the active `public/sounds/` clips. Older root sample collections and unselected public
audio studies are preserved privately; historical sample names are not current
checkout instructions. Extend the cue map and audition a reviewed source rather
than recovering an arbitrary old clip. David Pratt confirmed on 10 November
2026 that he created all currently shipped sounds; see
[asset authorship](../../../third-party-notices.md#other-source-and-assets).
“Recording” below describes the design account rather than a verified production
method. The private kit does not reproduce every shipped clip.

## The two-layer soundscape

The axis players hear is **material vs musical**, not recorded vs synthesized:

- **Table layer** — events you could film on a real table (dice, piece
  placement, card movement, the robber landing). These sound like *matter*:
  thumps, noise, impacts, **no melody**. Production method is inaudible; the
  dice stay recordings because they're great, not because they must be.
- **Interface layer** — the game talking to you (turn flow, prompts, awards,
  outcomes, timers). These speak in **pitch and motif**.
- **The glyph pattern** — when a physical event carries hidden meaning (a
  steal vs an ordinary card move), the real sound carries the event and a
  small pitched glyph layered *under* it carries the meaning. Never replace a
  physical sound to add meaning; layer.

## The family grammar

Everything is in **D major**, built from the Glasslift game-start anchor.

- **Signature motif**: 1–5–6 (D–A–B), "a lift that never lands." Start states
  it; your-turn quotes its first two notes; turn-end returns them (A→D).
- **Only win resolves.** The octave cadence is spent exactly once per match —
  that scarcity is what makes winning sound like winning. Win is also the only
  cue that touches D6. Everything else ends open.
- **Frequency sets weight.** The more often a cue plays, the shorter and drier
  it is. Your-turn and ticks are near-dry; win/lose carry the reverb tails.
- **Audio urgency is personal.** Negative/urgent cues fire for the local
  player only (your award claims, your low clock); shared visuals may cover
  both players, but sound about someone else's problem is noise.
- **Game-start belongs to a fresh board load, not match-found** — the homepage
  primes the asset and a successful match commit arms a short-lived,
  match-scoped transition. GameEffects consumes that marker atomically when
  the real GameScreen mounts. Refresh, reconnect, replay, and direct-link
  mounts have no marker, so they stay silent. Native autoplay remains
  best-effort, especially in a background tab, and must never block the board.
  On a fresh game, turn:start waits for the jingle's playback-completion event
  plus a 0.5s gap, then plays only if it is still the local player's turn.
- **Scale-degree vocabulary**: low D = home/ground/time · C♯ (leading tone) =
  act now · F natural (minor third) = misfortune/loss · B♭ = lament · the
  octave = victory · repeated notes = herald (reserved for awards) · a pitch
  *droop* = deflation (discard, robber block). The discard sigh's quarter-tone
  sag is the family's one deliberately out-of-tune note — keep it unique.
- **Voices** (from the private synthesis toolkit): `beep_glass` (detuned sine
  unison — the core voice, Sonic Pi `:beep` DNA), `sine_pluck` (motion),
  `sine_bloom` (octave-bloom arrivals), `beep_droop` (deflation), `sub_thump`
  + 700 Hz knock (ground that survives laptop speakers), filtered-noise
  risers (lift — if you can point at the whoosh, it's too loud).
- **Anti-patterns**: no FM/inharmonic pings in sine-pure contexts (they read
  as fantasy shimmer — a banned aesthetic); no chiptune, orchestration,
  casino, or wooden-tabletop sounds; awards/lesser cues never get win's bloom.

## Shipped cue inventory

| Cue key | Asset | Gesture |
|---|---|---|
| game:start | game-start.mp3 | Glasslift: pluck run → bloom → hanging B |
| turn:start | your-turn.mp3 | D→A quote + low tap, featherweight |
| turn:end | turn-end.mp3 | "Full Stop": one muted low-D dot, quietest cue |
| award:claim:road | award-road.mp3 | fanfare walking 5-6-7-8, panning L→R |
| award:claim:army | award-army.mp3 | martial ta-ta-ta → held bugle third |
| discard:required | discard-required.mp3 | "Chromatic Sigh": G–F♯–F, last note sags flat |
| resource:blocked | resource-blocked.mp3 | payout that deflates (A→F micro-droop) |
| timer:low / timer:critical | timer-low/critical.mp3 | tick + half-tick per second; critical rises a fourth; local player's clock only |
| game:win | game-win.mp3 | "Ta-Da": D–A–B statement → land D5 → crown D6 |
| game:lose | game-lose.mp3 | exact mirror: D–G–F falling → settle → sink |

**Button presses (3 December 2026).** Heavy buttons click like physical
buttons: table layer, no pitch, no meaning. They are recorded multi-sample
sprites from Josh Comeau's MIT-licensed [Button Sounds](https://buttons.joshwcomeau.com/)
(the only shipped sounds David didn't make; see the third-party notices),
played by `usePressSound` in `app/ui/pressSounds.js` rather than the game's
cue bus, because the homepage has no game effects. Each press draws a random
press sample (never the one just played) and the release draws its own,
with ±10% pitch.

| Button | Sound | Notes |
|---|---|---|
| End turn, desktop and phone | `button-sounds/low-thumps.mp3` (6 samples), volume 0.5 | press, then release when the pointer or key lets go; on phone the hold fill sits between them; `turn:end`'s Full Stop follows at the hand-off, so audition the two together when retuning |
| Homepage play buttons | `button-sounds/hi75-soft.mp3` (7 samples), volume 0.4 | lighter, so the game-start jingle stays the event |

Wiring lives in `app/_features/game/effects/soundThemes.js` (theme map; unknown cue
names no-op; every cue remains eligible in background tabs, subject to mute,
audio unlock and browser suspension) and
emitters in `GameEffects.js` (bgio-effect listeners and state-transition
effects plus fresh-board game-start consumption), `GameScreen.js` (discard
prompt and live match identity), `app/_features/game/hud/LowTimerCue.js` (owns its own
ticker so GameScreen never re-renders), and the transition arming/preload path
in `app/_features/home/HomeTableClient.js` and
`app/_features/matches/lobby/useLobbyHomeActions.js`. Card transfers support a per-transfer `cueName`
override (`effects/cardTransfer.js`) — the route for premixed woosh+glyph
variants.
Tests: `app/_features/game/effects/__tests__/soundThemes.test.js` (mapping assertions) and
`app/_features/game/effects/__tests__/SoundCueWiring.source.test.js` (emitter source checks).

## The working process (with David)

1. **Decompose emotion into gesture, never imitate the reference.** David
   briefs by feel: "sad trombone" meant a descending line whose last note sags
   flat; "fanfare-esque" meant repeated-note pickup + short-short-LONG held
   ending. Extract the mechanics, rebuild them sine-pure.
2. **Audition before wiring.** Render candidates, loudness-match (melodic cues
   to −16 LUFS via `ffmpeg -af ebur128`; ticks/confirmations by peak — short
   files gate out of integrated LUFS), sanity-check spectrograms
   (`showspectrumpic`), publish to the audition artifact with WAVs attached,
   and let David verdict. Offer an **A/B pair when the emotional read is
   debatable** (kind vs neutral lose, breath vs material robber); a single
   candidate when the spec is precise. Exception: a precise mechanical spec
   from David ("a tick and then a half tick") can be built and wired directly.
3. **Keep the board honest.** Winners get decided/wired badges; losers are
   retired visibly; open proposals stay at the bottom. Republish the same
   file path (or pass `url`) to keep the artifact URL stable.
4. **Promotion**: approved WAV → 192k mp3 in `public/sounds/` → theme entry →
   emitter if new → test updates → run the effects test folder + awardLogging
   + tabAttention suites + eslint. Commit assets / wiring / recipes separately.
5. **Baked rhythm beats scheduled rhythm**: multi-hit cues that repeat (timer
   tick+half-tick) ship as one asset with the subdivision baked in, so event
   jitter can't smear it.

## Hard-won lessons

- **Check what already sounds before adding.** The steal "gap" turned out to
  already play the card woosh via cardTransfer; the robber-block event already
  had `blockedTileIds` and a visual flash, needing only a one-line cue emit.
- **Prevented events deserve cues.** Silence is ambiguous — the robber-block
  sound exists because "no resources" could mean "missed" or "robbed."
- **Loudness-match before comparing.** Unmatched A/Bs crown the loudest clip.
- **Win/lose are structural twins** — when win's shape changes, re-derive lose
  as its interval-exact inversion rather than leaving a stale mirror.
- **Never sweep concurrent working-tree changes into sound commits.**

## Parked backlog (agreed, deliberately not built)

Robber-landing + steal-glyph proposals (on the artifact board, unwired) ·
trade-confirmed tick · trade-offer attention cue (when `offerTrade` in
`lib/game-runtime/Game.js` ships — discard-class) · chat message · invalid-action feedback ·
opponent award-loss (currently local claims only) · ambience/music (untouched
category; the homepage's "ambient tabletop life" direction is the natural
opening). A Catan Universe audio audit (2026-08) confirmed no other missing
event classes.

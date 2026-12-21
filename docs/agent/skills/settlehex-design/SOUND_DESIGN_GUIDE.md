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
than recovering an arbitrary old clip. David Pratt created the game effects. The two press sample sprites and the
chat tick use Button Sounds recordings. See the
[asset credits](../../../third-party-notices.md#button-sounds-press-samples).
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
  **Tile outcomes are public.** A cue that reports what happened at a tile
  (resource pops, the robber-block deflation, the robber landing thud) plays
  for everyone, like the board flash it accompanies. "This tile was denied"
  is true for both players; only the feeling differs. A personal layer goes
  on top as a glyph (the robber landing on you), never in place of the public
  sound. David confirmed the robber-block cue is public by design (2026-12-02).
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
  risers (lift — if you can point at the whoosh, it's too loud), and
  `felt` (a felt piano: harmonic partials that fade faster the higher they
  are, a soft hammer), which belongs to the dev-card play family only, so
  those cues stand apart from the glass interface voice.
- **Anti-patterns**: no FM/inharmonic pings in sine-pure contexts (they read
  as fantasy shimmer — a banned aesthetic); no chiptune, orchestration,
  casino, or wooden-tabletop sounds; awards/lesser cues never get win's bloom.

## Shipped cue inventory

| Cue key | Asset | Gesture |
|---|---|---|
| game:start | game-start.mp3 | Glasslift: pluck run → bloom → hanging B |
| placement:complete | placement-complete.mp3 | Ripple lifts each settlement with its road. The last pair starts on B in the D–A–B motif. |
| turn:start | your-turn.mp3 | D→A quote + low tap, featherweight |
| turn:end | turn-end.mp3 | "Full Stop": one muted low-D dot, quietest cue |
| award:claim:road | award-road.mp3 | fanfare walking 5-6-7-8, panning L→R |
| award:claim:army | award-army.mp3 | martial ta-ta-ta → held bugle third |
| award:lost:road | award-lost-road.mp3 | the road claim mirrored around D: G–F–E♭–D walking down, B♭ blooming in under the D; only the player who lost it |
| award:lost:army | award-lost-army.mp3 | the army claim mirrored around D: three high G pickups fall a sixth to B♭, G blooming in under it; only the player who lost it |
| discard:required | discard-required.mp3 | "Chromatic Sigh": G–F♯–F, last note sags flat |
| resource:blocked | resource-blocked.mp3 | payout that deflates (A→F micro-droop) |
| build:city:lift | city-lift.mp3 | A 145 ms reversed excerpt of David Pratt’s settle.mp3 plays as the settlement rises. Skip it for reduced motion and when finishing unseen moves in a hidden tab. |
| build:city | city.mp3 | The original softened settlement knock, down three semitones, with a short body thump. Skip 40 ms of silence so both hit on contact. |
| robber:land | robber-land.mp3 | table layer: landing thud, low settle noise, a whisper of air; no pitch; everyone hears it |
| robber:land:you | robber-land-you.mp3 | the same thud with a low-F breath glyph premixed under it; only for a viewer whose buildings the landing blocks |
| resource:travel:start | card_woosh.mp3 | table layer: a card arriving in a hand (payouts, a trade's received cards, Year of Plenty) |
| resource:travel:out | card-woosh-out.mp3 | table layer: the same woosh tilted darker; a card leaving a hand (discards, a trade's given cards, Monopoly) |
| resource:steal | card-woosh-steal.mp3 | table layer: the same woosh tilted brighter, which brings its own high partials forward as a small chime; a robber steal, heard by both players |
| devcard:reveal:face | devcard-reveal.mp3 | "this is what you got": a short rising noise swish into an open A-over-D chord with a little room, as a bought card's face turns up; the buyer only; doesn't resolve |
| devcard:knight:face | devcard-knight.mp3 | A short B pickup into a low, open A–E–A on felt piano. A muted drum reinforces the attack. Both players hear it. |
| devcard:roadBuilding:face | devcard-road-building.mp3 | Two short pairs of felt-piano notes, F♯–A then B–C♯, moving slightly left to right. The last note hangs on C♯. Both players hear it. |
| devcard:yearOfPlenty:face | devcard-year-of-plenty.mp3 | A soft felt-piano chord opens from D and low A through F♯ to B. The upper notes fan out gently. Both players hear it. |
| devcard:monopoly:face | devcard-monopoly.mp3 | "Flurry": felt piano; a fast low run A–B–D–E–F♯ that hangs on B, scooped up all at once; both players |
| chat:message | chat-message.mp3 | the first 7 ms of a soft recorded mouse click (Button Sounds), darkened: a tiny tick, the quietest cue; only for someone else's new message, one per quick run of messages |
| timer:low / timer:critical | timer-low/critical.mp3 | tick + half-tick per second; critical rises a fourth; local player's clock only |
| game:win | game-win.mp3 | "Ta-Da": D–A–B statement → land D5 → crown D6 |
| game:lose | game-lose.mp3 | exact mirror: D–G–F falling → settle → sink |

**Button presses (3 December 2026).** Heavy buttons click like physical
buttons: table layer, no pitch, no meaning. They are recorded multi-sample
sprites from Josh Comeau's MIT-licensed [Button Sounds](https://buttons.joshwcomeau.com/)
(with the chat tick cut from the same pack, the only shipped sounds David didn't make; see the third-party notices),
played by `usePressSound` in `app/ui/pressSounds.js` rather than the game's
cue bus, because the homepage has no game effects. Each press draws a random
press sample (never the one just played) and the release draws its own,
with ±10% pitch.

| Button | Sound | Notes |
|---|---|---|
| End turn, desktop and phone | `button-sounds/low-thumps.mp3` (6 samples), volume 0.5 | press, then release when the pointer or key lets go; on phone the hold fill sits between them; `turn:end`'s Full Stop follows at the hand-off, so audition the two together when retuning |
| Homepage play buttons | `button-sounds/hi75-soft.mp3` (7 samples), volume 0.4 | lighter, so the game-start jingle stays the event |

Both button files use variable-bitrate MP3 to reduce the cost of the
silence between samples. Keep the sample positions when re-encoding.

During setup, the first unlocked placement prepares Ripple. Only the last
opening road entering main play triggers it, when its moving copy gives
way to the static board. Everyone watching shares the cue. Reduced motion
keeps the sound. A roll or tab change before landing skips the transition.

The board preloads common effects when idle. `preload: false` reserves a
clip for first use. Awards and results only load for the viewer who hears
them. The opening jingle has its own home-screen prime, and the unused
trade-offer cue stays out of the idle preload. Muting also skips preloads.
After changing an MP3, restart the dev server to refresh its URL version.
See [sound customization](../../../customization/themes-and-sounds.md).

Wiring lives in `app/_features/game/effects/soundThemes.js` (theme map; unknown cue
names no-op; every cue remains eligible in background tabs, subject to mute,
audio unlock and browser suspension) and
emitters in `GameEffects.js` (bgio-effect listeners and state-transition
effects plus fresh-board game-start consumption), `GameScreen.js` (discard
prompt and live match identity), `app/_features/game/hud/LowTimerCue.js` (owns its own
ticker so GameScreen never re-renders), and the transition arming/preload path
in `app/_features/home/HomeTableClient.js` and
`app/_features/matches/lobby/useLobbyHomeActions.js`. Card transfers support a per-transfer `cueName`
override (`effects/cardTransfer.js`); the builders in
`effects/cardTransferPayloads.js` use it to pick the direction woosh. A
transfer's `wave` holds it back until every card of the earlier waves has
landed, plus `TRANSFER_WAVE_PAUSE` (0.04 s): a port trade's given cards fly
out first, then its received cards come in. A transfer's `stagger` sets the
gap between cards leaving a hand, picked by ear on 2026-12-03: 110 ms for a
trade's given cards, so each reads, and 80 ms for discards and Monopoly. Audition with a port trade in
`/dev/sandbox` (roll, add cards with *Quick resources*, then *Trade*).

The discard audition agreed on 11 December 2026 keeps the first card at
full level, then softens and lowers the remaining wooshes. Each hand starts
its own sequence. The outgoing clip's peak stays on the 80 ms beat as its
rate falls. Trades and cards taken by Monopoly keep their original levels.
Try *Discard after a seven* in the sandbox.

For a mixed roll, `effects/rollDistribution.js` releases the payout log at
the last landing, then gives the blocked tile its flash and sound 300 ms
later. A blocked-only roll waits for the dice. Check the live timing at
`/dev/sandbox?preset=production-eight-current`. The other production-eight
preset has a separate experiment with number-token highlights.

The robber landing has two emitters, because the mover never sees the hop
animation: `effects/robberMove.js` fires on the hop's squash frame (~0.94 s)
for everyone else, or immediately when reduced motion skips the hop, and
`board/Board.js` (`onRobberLanded`) fires when the mover's dragged robber comes
to rest (on click in minimal-motion mode). Both resolve the cue through
`effects/robberLandingCue.js`, which decides plain thud vs glyph per viewer.
Audition both in `/dev/sandbox`: the *Robber move* preset for your own
placement, and *Opponent Robber onto You / Elsewhere* for the hop.
A steal waits for that landing: the engine emits `robberMove` and
`robberSteal` together, so `effects/robberStealGate.js` holds the card transfer
until the hop runner reports the landing (`onLanded`), then starts it 150 ms
later so its woosh falls about 0.3 s after the thud. The mover, who sees no
hop, gets the steal straight away; a landing that never reports releases it
after 2.5 s. The steal carries no glyph of its own: the victim's low F is on
the landing. Its woosh is the bright `resource:steal` for both players.
Monopoly plays one leaving woosh per card taken, for everyone, with no glyph
(decided 2026-12-03).
A bought dev card's reveal chime is timed to the picture, not the flip's
start: `getDevCardFaceShowsAfter` (in
`effects/dev-card-purchase/devCardPurchaseRevealModel.js`) finds when the face
first shows (the 3D flip passes edge-on about 60 ms in, because its ease
overshoots), and the cue starts `DEV_CARD_REVEAL_CHIME_LEAD` (0.22 s, the
swish before the chord) earlier, so the chord lands on the face. If the flip's
speed or ease changes, the chime follows. Audition it by buying a card in
`/dev/sandbox`.
A played dev card names itself as its face shows (`effects/devCardPlay.js`,
`devcard:<cardType>:face`): your own card is face up from
the start, so its sound lands `LOCAL_FACE_CUE_AT` (0.2 s) in, once it has
mostly popped out of your hand. The four local play cues skip 130 ms of
quiet lead-in so the swish peaks about 78 ms into the play, before the
first piano note. An opponent's card sounds as its face swaps in at the
flip's midpoint (about 1.01 s after the untrimmed flip woosh).
Under reduced motion it plays straight away. The four share one felt-piano
voice, so "a dev card was played" is one colour and the tune says which, and
they are levelled to the same loudness (K about -24). Audition the opponent
side with *Opponent Plays …* in `/dev/sandbox`. For your own play, use the
*Dev-card ready* preset and click Monopoly in your hand.

The 12 December 2026 revision of Knight, Road Building and Year of Plenty
uses original synthesis with the SettleHex sound kit and a reconstruction
of the felt piano. No third-party samples or credits are involved. Monopoly
keeps its 3 December recording. All four measure −24.2 LUFS at maximum
momentary loudness with their respective theme volumes applied.

A chat message clicks for whoever receives it (`effects/chatMessageCue.js`,
used in `GameScreen.js`): messages already there when the game opens, and
your own, stay silent, and after a click further messages are silent for
`CHAT_CUE_QUIET_MS` (3 s), so a run of "gg" "wp" is one tick. Replays stay
silent. The sandbox has no chat connection, so check it in a real game.
Award sounds resolve per viewer in `effects/awardCue.js` (claim for the new
owner, loss for the previous owner, nothing for anyone else); `GameEffects.js`
and the sandbox's award replays both use it. When a cut leaves Longest Road
unclaimed, `awardLost` plays the road-loss cue for the previous owner.
Audition the award sounds with *Replay Road / Army Takeover* in `/dev/sandbox`.
Tests: `app/_features/game/effects/__tests__/soundThemes.test.js` (mapping assertions) and
`app/_features/game/effects/__tests__/SoundCueWiring.source.test.js` (emitter source checks).

## Table-layer balance

Balanced on 2026-12-03 by perceived loudness (K-weighted momentary maximum,
`ffmpeg -loglevel verbose -af volume=V,ebur128=framelog=verbose`), at each
cue's theme volume. Approximate in-game levels:

| Group | Sounds | Level |
|---|---|---|
| Pieces | settlement −27, city −24.5 (a little bigger), road −28 (a little lighter) | about −27 |
| Robber | landing thud | about −26 |
| Cards | woosh per card (arriving and leaving at 0.4; the bright steal woosh at 0.3, because its chime sounds louder than it measures) | about −31 |
| Pops | resource pop, dev-card reveal pop | about −30, level with a woosh: it plays once per card |
| Dice | lead-in and layered throws | −32 to −40, left as they are |

The pop keeps its original file (David likes its snap); only its volume
dropped, from 0.4 to 0.18. Its brief upward chirp sits between family pitches,
but at ~20 ms it reads as a click, not a note, so it doesn't clash with D major.
Sine-pure retunes (A on D, B on A) lost the snap: the original's bright,
noisy attack is what makes it feel juicy.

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
- **One misfortune glyph per moment.** In 1v1, a steal from you only ever
  comes with the robber landing on your tile. The landing carries the low-F
  glyph, and the steal stays a plain card woosh, so "I got robbed" sounds
  once. David re-auditioned glyph-on-both against landing-only on 2026-12-02
  and kept landing-only. A Monopoly glyph on the first card taken was tried
  and dropped (2026-12-03): the leaving wooshes already say "cards went".
- **Order the sounds the way the story happens.** The engine emitted the steal
  and the robber's move together, so the victim's card flew off about 0.8 s
  before the robber landed: the consequence before the cause. When two
  effects share a moment, sequence the later one off the earlier one's
  animation, not off the engine's emit order.
- **Derive variants by re-rendering the recipe, never by editing the mix.**
  The first award-loss attempt re-pitched single notes inside the shipped
  claim files. Spectra said the old note was gone, but David still heard the
  original chord under the new one: shimmer, room and attack partly stayed at
  the old pitch. Rebuilding the claim from measurements (verified by ear
  against the shipped file) and rendering the loss from that same recipe fixed
  it. The shipped claims stayed; only the losses use the rebuild.
- **Judge low sounds on laptop speakers.** City round 1 ("Heavy") was 73%
  sub-bass below 120 Hz. Laptops barely play that, so what David heard was the
  short pitched-down knock, close to a road's click. The fix was a body thump
  with harmonics in the audible low-mids, aligned to the knock's onset (the
  Heavy sub also started ~50 ms early, smearing into two hits).
- **Measure loudness the way the ear does.** Peak or plain RMS levels counted
  sub-bass the ear barely hears and made the table layer look 17 dB wide; on a
  K-weighted measure most of it was within 4 dB. A crude "laptop speaker"
  simulation (a 180 Hz high-pass) then said the robber thud was nearly silent
  on laptops, but David hears it fine on his. Trust real ears on real
  speakers over a simulated speaker. David doesn't want separate sounds for
  laptops and headphones: one sound has to work on both.
- **Direction beats variety.** Random takes of the woosh and pop (re-EQ'd or
  resynthesised per play) were auditioned on 2026-12-03 and dropped: they
  drifted in timing and smeared overlapping cards (a four-card discard
  sounded worse), and none told the player anything. Splitting the woosh by
  what the card is doing (arriving, leaving, stolen) gave variety that
  carries meaning. Keep the takes loudness-matched and onset-aligned to the
  original, so only the colour changes. A trade only reads as out-then-in if
  the animation plays it that way, so the received cards wait for the given
  ones.
- **Check a new tune against every shipped cue's notes.** Dev-card round 1's
  Knight rose D to A in the glass voice: the exact notes and voice of
  your-turn, so David heard it as the same sound. Its Road Building opened on
  the road award's first two notes. Pitch-track the shipped cues and avoid
  reusing an opening interval in the same voice. A new family of cues (dev
  cards) can take its own instrument, shared by the whole family.
- **Pick per card, and keep the family's shape.** The dev-card sounds took
  six rounds (2026-12-03). The harp was "too real"; the felt piano stayed. A
  seven-note sweep made Monopoly "too different" next to three- and four-note
  siblings, and Year of Plenty high up sounded like a celebration. Offering
  three or four takes per card, with each card picked on its own and a
  button that plays the take after the other three, got there. David kept
  asking for "several quick notes" for Monopoly, so the short-chord shape
  the others share wasn't a rule he wanted for every card.
- **Subtle means short, dark and quiet, in that order.** The chat tick took
  five rounds (2026-12-03). Whole recorded clicks were too long; very short
  synthesised ticks and pops were "way too hard" (instant starts, bright
  highs); soft pitched boops and plucks were still too strong. A volume
  slider on the audition page and an "In a game" button (a settlement, then
  the tick) helped. The winner was the darkened first instant of a soft
  mouse click, cut from 30 ms down to 7 ms; the extra length had been a few
  tiny re-hits and a tail, not the click itself.
- **Your own actions need their own trigger.** Animations that skip the actor
  (the robber hop, for example) can't be the only place a sound fires.

## Designed, waiting for their feature

Sounds picked ahead of the features they belong to (2026-12-03), so wiring
them later is only the trigger. Check each in context once the feature runs.

| Sound | Asset | Who hears it, and when |
|---|---|---|
| `trade:offer:received` (in the theme, nothing emits it yet) | trade-offer.mp3, volume 0.5 | "Call": B and E plucks into a held C♯ in the glass voice; act now, as urgent as discard:required. Only the player being offered a trade, and again for a counter-offer. Accepted needs no sound of its own (the card wooshes carry it); withdrawn or expired stays silent. |
| lobby join (not in the game theme) | lobby-join.mp3, volume 0.5 | "Hello": D and F♯ plucks rising into a ringing B, with a little room. The host of a custom game when someone joins, alongside `tabAttention` flashing the tab title; leaving is silent. It plays outside a game, so it belongs with the homepage's own player (`app/ui/pressSounds.js` style), not the game's AudioManager. It could also mark a matchmaking game being found. |

Still open: a quiet sound for the offering player when an offer is declined.
The takes auditioned were Shrug (C♯ falling to an A that sags slightly), Cards
back (the leaving woosh alone) and Cards back with that sagging A under it;
none was picked yet.

## Parked backlog (agreed, deliberately not built)

Tile-flash "this tile paid" sound (2026-12-03: candidates Lift, Glint and Step,
twins of the robber-block droop, didn't land; David leans towards a glimmer
but worries it would grate on nearly every roll; wait until the producing-tile
animation is settled, then design the sound to it) · invalid-action feedback ·
ambience/music (untouched
category; the homepage's "ambient tabletop life" direction is the natural
opening). A Catan Universe audio audit (2026-08) confirmed no other missing
event classes.

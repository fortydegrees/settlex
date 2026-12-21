// Before adding or revising cues, read
// docs/agent/skills/settlehex-design/SOUND_DESIGN_GUIDE.md — the sound identity's
// grammar and the audition workflow. Sound-authoring tools are maintained privately.

// The swish peaks at 208 ms. Skip its quiet lead-in on your own play so
// the attack clears the face cue at 200 ms. Flips and transfers keep it.
const localCardPlay = { src: "/sounds/card_woosh.mp3", volume: 0.42, startMs: 130 };

export const DEFAULT_THEME = {
  // A fresh match primes this before navigation. By idle time it has either
  // started playing or the viewer has joined a board that skips the jingle.
  "game:start": {
    src: "/sounds/game-start.mp3",
    preload: false,
    volume: 0.7
  },
  // Ripple quotes the opening D–A–B. Only a board still in setup needs it.
  "placement:complete": { src: "/sounds/placement-complete.mp3", volume: 0.52, preload: false },
  // Table-layer volumes were balanced by perceived loudness on 2026-12-03 (see
  // SOUND_DESIGN_GUIDE.md, "Table-layer balance"). The pop plays once per card,
  // so it sits level with a card woosh rather than above a settlement.
  "resource:pop:start": { src: "/sounds/ui-pop-resource-out.mp3", volume: 0.18 },
  // Card wooshes say which way a card is going (decided 2026-12-03): arriving in
  // a hand is the original woosh, leaving a hand (discards, cards given in a
  // trade, Monopoly) is a darker tilt of it, and a robber steal, heard by both
  // players, is a brighter tilt whose high partials read as a small chime. The
  // bright one sounds louder than it measures, so it sits lower.
  "resource:travel:start": { src: "/sounds/card_woosh.mp3", volume: 0.4 },
  "resource:travel:out": {
    src: "/sounds/card-woosh-out.mp3",
    volume: 0.4,
    // Only discards supply a sequence index. Hold the last step on long runs.
    peakMs: 208,
    sequence: [
      { gain: 1, rate: 1 },
      { gain: 0.79, rate: 0.994 },
      { gain: 0.63, rate: 0.986 },
      { gain: 0.58, rate: 0.976 },
      { gain: 0.59, rate: 0.96 },
      { gain: 0.59, rate: 0.95 },
      { gain: 0.56, rate: 0.94 },
      { gain: 0.56, rate: 0.93 }
    ]
  },
  "resource:steal": { src: "/sounds/card-woosh-steal.mp3", volume: 0.3 },
  "build:settlement": { src: "/sounds/settle.mp3", volume: 0.6 },
  "build:city:lift": { src: "/sounds/city-lift.mp3", volume: 1 },
  // The runner cues on contact. Skip the quiet lead-in before the city knock.
  "build:city": { src: "/sounds/city.mp3", volume: 0.7, startMs: 40 },
  "build:road": { src: "/sounds/road.mp3", volume: 0.76 },
  // Table layer: the robber hitting the board, heard by everyone. The ":you"
  // variant is the same thud with the low-F misfortune glyph premixed under it,
  // for a viewer whose buildings the robber just blocked.
  "robber:land": { src: "/sounds/robber-land.mp3", volume: 0.2 },
  "robber:land:you": { src: "/sounds/robber-land-you.mp3", volume: 0.2 },
  "devcard:buy:public": { src: "/sounds/card_woosh.mp3", volume: 0.34 },
  "devcard:reveal:pop": { src: "/sounds/ui-pop-resource-out.mp3", volume: 0.18 },
  // Interface layer, the buyer only: "this is what you got" as a bought card's
  // face turns up. A short rising swish into an open A-over-D chord; like every
  // cue but the win, it doesn't resolve home (picked as "Pack", 2026-12-03).
  "devcard:reveal:face": { src: "/sounds/devcard-reveal.mp3", volume: 0.36 },
  "devcard:reveal:travel": { src: "/sounds/card_woosh.mp3", volume: 0.4 },
  "devcard:knight:play": localCardPlay,
  "devcard:knight:flip": { src: "/sounds/card_woosh.mp3", volume: 0.36 },
  "devcard:knight:resolve": { src: "/sounds/card_woosh.mp3", volume: 0.38 },
  "devcard:roadBuilding:play": localCardPlay,
  "devcard:roadBuilding:flip": { src: "/sounds/card_woosh.mp3", volume: 0.36 },
  "devcard:roadBuilding:resolve": { src: "/sounds/card_woosh.mp3", volume: 0.34 },
  "devcard:yearOfPlenty:play": localCardPlay,
  "devcard:yearOfPlenty:flip": { src: "/sounds/card_woosh.mp3", volume: 0.36 },
  "devcard:yearOfPlenty:resolve": { src: "/sounds/card_woosh.mp3", volume: 0.34 },
  "devcard:monopoly:play": localCardPlay,
  "devcard:monopoly:flip": { src: "/sounds/card_woosh.mp3", volume: 0.36 },
  "devcard:monopoly:resolve": { src: "/sounds/card_woosh.mp3", volume: 0.34 },
  // Interface layer, heard by both players: which card was played, as its face
  // shows. All four share one felt-piano voice so "a dev card was played" is one
  // colour; the tune names the card. Levelled to match.
  "devcard:knight:face": { src: "/sounds/devcard-knight.mp3", volume: 0.32 },
  "devcard:roadBuilding:face": { src: "/sounds/devcard-road-building.mp3", volume: 0.27 },
  "devcard:yearOfPlenty:face": { src: "/sounds/devcard-year-of-plenty.mp3", volume: 0.33 },
  "devcard:monopoly:face": { src: "/sounds/devcard-monopoly.mp3", volume: 0.27 },
  "dice:roll": {
    // Dice visuals use these clip lengths to sync the shake and settle phases.
    leadIn: {
      variants: [
        "/sounds/dice-roll-test/dice_roll1.mp3",
        "/sounds/dice-roll-test/dice_roll2.mp3",
        "/sounds/dice-roll-test/dice_roll3.mp3",
        "/sounds/dice-roll-test/dice_roll4.mp3"
      ],
      durationMsBySrc: {
        "/sounds/dice-roll-test/dice_roll1.mp3": 424,
        "/sounds/dice-roll-test/dice_roll2.mp3": 567,
        "/sounds/dice-roll-test/dice_roll3.mp3": 458,
        "/sounds/dice-roll-test/dice_roll4.mp3": 498
      },
      volume: 0.32,
      timelineLeadMs: 120,
      shuffle: true
    },
    variants: [
      "/sounds/die-throw-1.mp3",
      "/sounds/die-throw-2.mp3",
      "/sounds/die-throw-3.mp3",
      "/sounds/die-throw-4.mp3"
    ],
    durationMsBySrc: {
      "/sounds/die-throw-1.mp3": 418,
      "/sounds/die-throw-2.mp3": 461,
      "/sounds/die-throw-3.mp3": 591,
      "/sounds/die-throw-4.mp3": 391
    },
    layers: 2,
    volume: 0.32,
    startDelayPortion: 0,
    impactLeadPortion: 0,
    layerDelayMs: [0, 20],
    shuffle: true,
    randomize: { volume: [0.9, 1.0], rate: [0.95, 1.05] }
  },
  "turn:start": { src: "/sounds/your-turn.mp3", volume: 0.6 },
  "turn:end": { src: "/sounds/turn-end.mp3", volume: 0.5 },
  // These are viewer-specific. Fetch only the one that actually plays.
  "game:win": { src: "/sounds/game-win.mp3", volume: 0.7, preload: false },
  "game:lose": { src: "/sounds/game-lose.mp3", volume: 0.6, preload: false },
  "award:claim:road": { src: "/sounds/award-road.mp3", volume: 0.55, preload: false },
  "award:claim:army": { src: "/sounds/award-army.mp3", volume: 0.55, preload: false },
  // The claim's exact mirror around D (as game:lose mirrors game:win), heard only
  // by the player the award was taken from.
  "award:lost:road": { src: "/sounds/award-lost-road.mp3", volume: 0.5, preload: false },
  "award:lost:army": { src: "/sounds/award-lost-army.mp3", volume: 0.5, preload: false },
  "discard:required": { src: "/sounds/discard-required.mp3", volume: 0.55 },
  "resource:blocked": { src: "/sounds/resource-blocked.mp3", volume: 0.5 },
  // A new chat message from someone else: the first 7 ms of a soft recorded
  // mouse click (Button Sounds, see the third-party notices), darkened. The
  // quietest cue; picked 2026-12-03 after longer and pitched takes felt too strong.
  "chat:message": { src: "/sounds/chat-message.mp3", volume: 0.25 },
  // Interface layer, only for the player being offered a trade (or a counter-
  // offer): "Call", B and E plucks into a held C#, act now; as urgent as
  // discard:required. Picked 2026-12-03, ahead of player trading: nothing emits
  // it yet (see SOUND_DESIGN_GUIDE.md, "Designed, waiting for their feature").
  "trade:offer:received": { src: "/sounds/trade-offer.mp3", volume: 0.5, preload: false },
  "timer:low": { src: "/sounds/timer-low.mp3", volume: 0.5 },
  "timer:critical": { src: "/sounds/timer-critical.mp3", volume: 0.6 }
};

import { DEFAULT_AVATAR_EMOJI } from "../../../../lib/shared/playerIdentity.js";

// Suggestions are local nicknames. The numbered account and the username
// reserved on sign-up have separate lifetimes.
const animals = {
  Badger: "🦡", Bat: "🦇", Bear: "🐻", Beaver: "🦫", Bee: "🐝", Cat: "🐱",
  Crab: "🦀", Deer: "🦌", Dolphin: "🐬", Dragon: "🐉", Duck: "🦆", Eagle: "🦅",
  Fox: "🦊", Frog: "🐸", Goat: "🐐", Goose: "🪿", Hare: "🐇", Koala: "🐨",
  Lion: "🦁", Llama: "🦙", Moose: "🫎", Mouse: "🐭", Otter: "🦦", Owl: "🦉",
  Panda: "🐼", Parrot: "🦜", Penguin: "🐧", Rabbit: "🐰", Raccoon: "🦝", Seal: "🦭",
  Shark: "🦈", Sheep: "🐑", Sloth: "🦥", Snail: "🐌", Snake: "🐍", Tiger: "🐯",
  Turtle: "🐢", Whale: "🐳", Wolf: "🐺",
};
const island = [
  "Acorn", "Amber", "Ash", "Birch", "Cedar", "Clover", "Coral", "Dune",
  "Fern", "Flint", "Frost", "Hazel", "Honey", "Ivy", "Jade", "Lake",
  "Maple", "Misty", "Moon", "Mossy", "Oak", "Olive", "Pebble", "Pine",
  "Reef", "River", "Rock", "Sandy", "Snow", "Sunny", "Tide", "Timber", "Willow",
  "Briar", "Brook", "Cloud", "Copper", "Dawn", "Dusk", "Ember", "Harbour",
  "Hollow", "Meadow", "Rain", "Star", "Storm", "Thistle", "Valley", "Wild",
];
const traits = [
  "Bold", "Busy", "Calm", "Cheeky", "Clever", "Cosy", "Daring", "Fancy",
  "Happy", "Jolly", "Lucky", "Merry", "Nimble", "Quiet", "Rogue", "Royal",
  "Rusty", "Shy", "Sleepy", "Sneaky", "Speedy", "Swift", "Wily", "Wise",
  "Brave", "Breezy", "Chilly", "Crafty", "Dapper", "Dizzy", "Fuzzy", "Gentle",
  "Grumpy", "Hasty", "Jumpy", "Keen", "Mighty", "Plucky", "Sly", "Snug",
  "Tiny", "Toasty", "Wobbly", "Woolly", "Zippy",
];
const roles = {
  Baker: "🥖", Bandit: "🥷", Baron: "👑", Builder: "🔨", Captain: "⛵",
  Farmer: "🌾", Fisher: "🎣", Knight: "🛡", Mason: "🧱", Miner: "⛏",
  Ranger: "🌲", Sailor: "⚓", Scout: "🧭", Settler: DEFAULT_AVATAR_EMOJI, Trader: "🤝",
};

const goods = { Brick: "🧱", Ore: "🪨", Sheep: "🐑", Wheat: "🌾", Wood: "🪵" };
const phrases = [
  ["OreElse", "🪨"], ["KnightShift", "🛡"], ["PassTheDice", "🎲"],
  ["BrickByBrick", "🧱"], ["BaaHumbug", "🐑"], ["RollModel", "🎲"],
  ["AllAboard", "⚓"], ["WheatAMinute", "🌾"], ["NoSevens", "🎲"],
  ["OneMoreRoad", "🛣"], ["OnARoll", "🎲"], ["SheepThrills", "🐑"],
  ["PortOfCall", "⚓"], ["RoadTrip", "🛣"], ["OreYouSure", "🪨"],
  ["RollAgain", "🎲"], ["MyTurn", "🎲"], ["OneMoreTurn", "🎲"],
  ["RollWithIt", "🎲"], ["LongRoadHome", "🛣"], ["TwoForOne", "⚓"],
  ["NoMoreOre", "🪨"], ["JustOneBrick", "🧱"], ["SaveMySheep", "🐑"],
  ["NotASeven", "🎲"], ["DealMeIn", "🤝"], ["OffToPort", "⛵"],
  ["HaveAHarbour", "⚓"], ["KnightOwl", "🦉"], ["WoolYouTrade", "🐑"],
  ["PipSqueak", "🐭"], ["LostAtSea", "🌊"], ["DiceToMeetU", "🎲"],
  ["AnyTakers", "🤝"], ["RockAndRoll", "🪨"], ["RoadBlock", "🛣"],
  ...Object.entries(goods).flatMap(([give, emoji]) => [
    ...(give === "Wood" ? [["NeedTimber", emoji]] : [[`GotAny${give}`, emoji], [`${give}Please`, emoji]]),
    ...Object.keys(goods).filter((want) => want !== give).map((want) => [`${give}For${want}`, emoji]),
  ]),
];

// Keep both words intact on narrow screens. In an animal + role pair the
// animal supplies the avatar, so OtterScout and MapleOtter both get an otter.
function pairs(starts, endings) {
  return starts.flatMap((start) => Object.entries(endings)
    .filter(([end]) => start.length + end.length <= 12)
    .map(([end, emoji]) => ({ name: start + end, emoji: animals[start] ?? emoji })));
}

export const suggestions = {
  islandAnimals: pairs(island, animals),
  playfulAnimals: pairs(traits, animals),
  characters: pairs(traits, roles),
  islanders: pairs(island, roles),
  animalCharacters: pairs(Object.keys(animals), roles),
  table: phrases.filter(([name]) => name.length <= 12).map(([name, emoji]) => ({ name, emoji })),
};

// Draw each style once per round, in random order. Otherwise the much
// larger animal lists would almost completely hide the table talk.
export function createNameRoller({ exclude = [], random = Math.random } = {}) {
  const blocked = new Set(exclude.map((name) => name.toLowerCase()));
  const recent = [];
  let remaining = [];
  return function nextName() {
    if (!remaining.length) remaining = Object.values(suggestions);
    while (remaining.length) {
      const [pool] = remaining.splice(Math.floor(random() * remaining.length), 1);
      const available = pool.filter(({ name }) => !blocked.has(name.toLowerCase()));
      if (!available.length) continue;
      const fresh = available.filter(({ emoji }) => !recent.includes(emoji));
      const choices = fresh.length ? fresh : available;
      const next = choices[Math.floor(random() * choices.length)];
      blocked.add(next.name.toLowerCase());
      recent.push(next.emoji);
      if (recent.length > 5) recent.shift();
      return next;
    }
    return null;
  };
}

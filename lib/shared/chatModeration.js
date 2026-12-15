// Keep this list narrow. An ambiguous word or a near miss should go through.
const slurs = [
  "nigger", "nigga", "faggot", "kike", "paki", "spic", "gook", "wetback",
  "raghead", "towelhead",
];
const substitutions = {
  a: "[a4@]", e: "[e3]", g: "[g9]", i: "[i1!]", o: "[o0]", s: "[s5$]", t: "[t7]",
};
const spellings = slurs.flatMap(word => {
  // Allow repeated letters, but never collapse a required double letter.
  const letters = [...word].map((letter, i) => {
    const pattern = substitutions[letter] ?? letter;
    return word[i + 1] === letter ? pattern : pattern + "+";
  });
  // Spaces only count if every letter is separated. Otherwise "go ok" gets blocked.
  return [letters.join("[._*-]*"), letters.join("[\\s._*-]+")];
});
const slur = new RegExp(`(?<![\\p{L}\\p{M}])(?:${spellings.join("|")})s?(?![\\p{L}\\p{M}])`, "iu");

export const CHAT_BLOCKED = "Message blocked by filter.";

export function containsSlur(text) {
  return slur.test(text.normalize("NFKC").replace(/\p{Cf}/gu, ""));
}

// Only mask the stem of known words. Keep the original spelling, case and
// punctuation everywhere else, including in names containing these letters.
const strongSwear = /(?<![\p{L}\p{M}\p{N}])(mother|un)?(?:fuck|cunt)(ed|ing|ers?|s|in)?(?![\p{L}\p{M}\p{N}])/giu;

export function moderateChat(text) {
  if (containsSlur(text)) return null;
  return text.replace(strongSwear, "$1****$2");
}

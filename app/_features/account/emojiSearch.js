// emojiData.json comes from Unicode's emoji-test.txt (see third-party notices).
// Search the complete catalogue, including sequences the OS keyboard pastes
// without presentation selectors. Only catalogue entries can be selected.
const fold = (text) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function searchEmoji(groups, category, query) {
  const search = query.trim();
  if (!search) return groups[category] ?? [];
  const terms = fold(search).split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const symbol = search.replaceAll("\uFE0F", "");
  const matches = [];
  for (const group of Object.values(groups)) {
    for (const entry of group) {
      const [emoji, name] = entry;
      if (emoji.replaceAll("\uFE0F", "") === symbol) return [entry];
      const label = fold(name);
      if (terms.every((term) => label.includes(term))) matches.push(entry);
    }
  }
  return matches;
}

// The rows share one linear ruler. Each turn gets a single position, even
// when the player bought multiple cards and we fan them around that position.
export function layoutDevCards(cards, width, position) {
  if (!cards.length || !width) return [];
  const gap = Math.max(16, Math.min(24, width / 21));
  const spread = Math.max(13, gap * 2 / 3);
  const turns = [];
  for (const card of cards) {
    const last = turns.at(-1);
    if (card.turn > 0 && last?.turn === card.turn) last.cards.push(card);
    else turns.push({ turn: card.turn, cards: [card], target: position(card.turn) * width });
  }

  function placeRow(groups) {
    const runs = [];
    let edge = 0;
    groups.forEach((group, i) => {
      const count = group.cards.length;
      const radius = Math.min(width, (count - 1) * spread) / 2;
      // Leave a little extra room beside the angled corners of a fan.
      if (i) {
        const besideFan = count > 1 || groups[i - 1].cards.length > 1;
        edge += besideFan ? gap * 1.125 : gap;
      }
      const offset = edge + radius;
      edge += 2 * radius;

      // Subtract the space reserved for preceding cards. Only merge runs
      // that collide, so isolated turns keep their exact positions.
      const run = { anchor: group.target - offset, items: [{ ...group, offset, radius }] };
      while (runs.length && runs.at(-1).anchor > run.anchor) {
        const prev = runs.pop();
        const size = prev.items.length + run.items.length;
        run.anchor += (prev.anchor - run.anchor) * prev.items.length / size;
        run.items.unshift(...prev.items);
      }
      runs.push(run);
    });

    const row = runs.flatMap(({ anchor, items }) => {
      const start = Math.max(0, Math.min(anchor, width - edge));
      return items.map(item => ({ ...item, centre: start + item.offset }));
    });
    // Split between turns if one row would move a purchase too far from
    // its true turn. Balance both rows so the last card isn't left alone.
    const displaced = row.some(({ centre, target }) => Math.abs(centre - target) > width / 10);
    if (groups.length > 1 && (edge > width || displaced)) {
      const middle = Math.ceil(groups.length / 2);
      return [...placeRow(groups.slice(0, middle)), ...placeRow(groups.slice(middle))];
    }
    return [row.flatMap(({ cards: draws, centre, radius }) => {
      const count = draws.length;
      return draws.map((card, index) => {
        const tilt = count === 1 ? 0 : 2 * index / (count - 1) - 1;
        return { card, index, count, x: centre + tilt * radius, angle: tilt * 11 };
      });
    })];
  }

  return placeRow(turns);
}

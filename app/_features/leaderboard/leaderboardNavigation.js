const INITIAL_LIMIT = 10;
const INITIAL_SETTLING_LIMIT = 5;

function readLimit(value, minimum) {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return minimum;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? Math.max(minimum, parsed) : minimum;
}

export function readLeaderboardQuery(query = {}) {
  return {
    view: query.view === "around" ? "around" : "top",
    limit: readLimit(query.limit, INITIAL_LIMIT),
    settlingLimit: readLimit(query.settlingLimit, INITIAL_SETTLING_LIMIT),
  };
}

export function leaderboardLinks(path, { limit, settlingLimit }, preset) {
  const href = (params) => {
    const query = new URLSearchParams(params);
    if (preset) query.set("preset", preset);
    return query.size ? `${path}?${query}` : path;
  };
  return {
    topHref: href(limit > INITIAL_LIMIT ? { limit } : {}),
    aroundHref: href(limit > INITIAL_LIMIT ? { view: "around", limit } : { view: "around" }),
    moreHref: href({ limit: limit + INITIAL_LIMIT, settlingLimit }),
    moreSettlingHref: href({ settlingLimit: settlingLimit + INITIAL_SETTLING_LIMIT, limit }),
  };
}

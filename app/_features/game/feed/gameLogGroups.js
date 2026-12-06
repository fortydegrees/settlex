// Presentation model for the game log ("beats"). The log carries no causal ids,
// so a beat is inferred from adjacency within one turn, which matches the
// engine's emission order: a head entry starts a beat and the entries that
// follow join it while they are of a type the head can cause. Replay then uses
// event indices to find the exact seek targets within the beat.

const TIMEOUT_TEXT = " (timeout)";
const SERVER_RESULT_TYPES = new Set(["server:resign", "server:disconnectForfeit", "server:idleForfeit"]);
// Speech and presence rows sit beside the game, not inside a beat. They are
// shown after the beat they arrive in, so a reply cannot split a roll from
// its payouts.
const isAside = (entry) => entry?.type === "table:talk" ||
  (entry?.type?.startsWith("server:") && !SERVER_RESULT_TYPES.has(entry.type));

const isSetupEntry = (entry) => entry?.phase === "placement" || entry?.data?.initialPlacement === true;
const isDevRoad = (entry) => entry?.type === "build:road" &&
  (entry.data?.via === "devCard" || entry.data?.free === true);

// Which entries may join a beat started by `head`. `beat` is the lines so far.
function canJoin(head, beat, entry) {
  const { type } = entry;
  switch (head.type) {
    case "roll":
      return type === "resource:gain" || type === "resource:shortage" || type === "discard";
    case "robber:move":
      return type === "robber:steal" && !beat.some((line) => line.entry.type === "robber:steal");
    case "dev:play":
      switch (head.data?.cardType) {
        case "knight":
          return type === "award:largestArmy" ||
            (type === "robber:move" && !beat.some((line) => line.entry.type === "robber:move")) ||
            (type === "robber:steal" && beat.some((line) => line.entry.type === "robber:move") &&
              !beat.some((line) => line.entry.type === "robber:steal"));
        case "yearOfPlenty":
          return type === "resource:gain" && entry.actorId === head.actorId;
        case "monopoly":
          return type === "dev:monopolyResult";
        case "roadBuilding":
          return (isDevRoad(entry) && beat.filter((line) => line.entry.type === "build:road").length < 2) ||
            type === "award:longestRoad";
        default:
          return false;
      }
    case "build:settlement":
      if (isSetupEntry(head)) {
        return entry.actorId === head.actorId && (
          (type === "resource:gain" && !beat.some((line) => line.entry.type === "resource:gain")) ||
          (type === "build:road" && isSetupEntry(entry) && !beat.some((line) => line.entry.type === "build:road")));
      }
      return type === "award:longestRoad";
    case "build:road":
      return type === "award:longestRoad";
    default:
      return false;
  }
}

const sameTurn = (a, b) => !Number.isFinite(a?.turn) || !Number.isFinite(b?.turn) || a.turn === b.turn;

// Roll payouts name each player; anything else a beat's own player did reads
// as a continuation ("Stole … from …").
function presentLine(row, { head, nested }) {
  // The icon column carries the avatar's job (the event's art), so names lose
  // their emoji and cards are named without repeating their art.
  let tokens = row.tokens.map((token) => {
    if (token.kind === "player") return { ...token, emoji: null };
    if (token.kind === "devCard") return { ...token, plain: true };
    return token;
  });
  let timedOut = false;
  const last = tokens.at(-1);
  if (last?.kind === "text" && last.text === TIMEOUT_TEXT) {
    tokens = tokens.slice(0, -1);
    timedOut = true;
  }
  const entry = row.entry;
  if (entry.type === "roll") {
    const dice = tokens.filter((token) => token.kind === "die");
    if (dice.length) {
      const index = tokens.lastIndexOf(dice.at(-1));
      const total = entry.data?.total ?? dice.reduce((sum, token) => sum + Number(token.value), 0);
      tokens = [...tokens.slice(0, index + 1), { kind: "diceTotal", value: total }, ...tokens.slice(index + 1)];
    }
  }
  const dropsActor = nested && head.type !== "roll" && entry.actorId != null &&
    entry.actorId === head.actorId && tokens[0]?.kind === "player" && tokens[1]?.kind === "text";
  const isPlacementGain = nested && entry.type === "resource:gain" &&
    head.type === "build:settlement" && isSetupEntry(head);
  if (dropsActor) {
    const text = tokens[1].text.trimStart();
    const continuation = isPlacementGain ? "Received " : text.charAt(0).toUpperCase() + text.slice(1);
    tokens = [{ ...tokens[1], text: continuation }, ...tokens.slice(2)];
  }
  // Consecutive cards of one resource sit tight; a new kind gets a small gap.
  tokens = tokens.map((token, index) => {
    if (token.kind !== "resource") return token;
    const previous = tokens[index - 1];
    return { ...token, cluster: previous?.kind === "resource" ? (previous.resource === token.resource ? "same" : "next") : "first" };
  });
  const isRoad = entry.type === "build:road";
  const showIcon = !nested || entry.type.startsWith("award:") || isRoad;
  return {
    key: row.key,
    entry,
    tokens,
    timedOut,
    nested,
    isPlacementSettlement: entry.type === "build:settlement" && isSetupEntry(entry),
    isServerEntry: row.isServerEntry,
    icon: showIcon ? getLogLineIcon(entry, row.roadRotation) : null,
  };
}

export function getLogLineIcon(entry, roadRotation) {
  const { type, data = {} } = entry ?? {};
  switch (type) {
    case "roll": return Array.isArray(data.dice) ? { kind: "dice", dice: data.dice.slice(0, 2) } : { kind: "dice", dice: [] };
    case "build:settlement": return { kind: "piece", piece: "settlement", playerId: entry.actorId };
    case "build:city": return { kind: "piece", piece: "city", playerId: entry.actorId };
    case "build:road": return {
      kind: "piece", piece: "road", playerId: entry.actorId,
      ...(roadRotation != null ? { rotation: roadRotation } : {}),
    };
    case "robber:move":
    case "robber:skip": return { kind: "robber" };
    case "trade:maritime": return { kind: "trade" };
    case "dev:buy":
    case "dev:play": return { kind: "devCard", cardType: data.cardType ?? null };
    case "dev:monopolyResult": return { kind: "devCard", cardType: "monopoly" };
    case "award:longestRoad": return { kind: "award", award: "longestRoad" };
    case "award:largestArmy": return { kind: "award", award: "largestArmy" };
    case "table:talk": return { kind: "speech" };
    default:
      if (type?.startsWith("server:")) return { kind: "server" };
      return { kind: "cards" };
  }
}

function presentWin(row, results) {
  const data = row.entry.data ?? {};
  const resultEntry = results.find((result) => result.entry)?.entry;
  const winner = row.tokens.find((token) => token.kind === "player");
  const loserId = resultEntry?.data?.playerId ?? resultEntry?.playerId;
  return {
    key: row.key,
    isWin: true,
    entryKeys: [...results.map((result) => result.key), row.key],
    winner: winner ?? null,
    reason: data.reason ?? null,
    loserId: loserId != null ? String(loserId) : null,
    turnNumber: row.turnNumber ?? null,
  };
}

export function groupGameLogRows(rows = [], seekIndexByKey) {
  const canFoldResult = (resultKey, winKey) => {
    const resultIndex = seekIndexByKey?.[resultKey];
    const winIndex = seekIndexByKey?.[winKey];
    return !Number.isInteger(resultIndex) || !Number.isInteger(winIndex) || resultIndex === winIndex;
  };
  const out = [];
  let beat = null;
  let asides = [];
  const flush = () => {
    if (beat) {
      out.push({
        key: beat.lines[0].key,
        isBeat: true,
        lines: beat.lines,
        entryKeys: beat.lines.map((line) => line.key),
      });
      beat = null;
    }
    asides.forEach((row) => out.push(beatOf(row)));
    asides = [];
  };
  const beatOf = (row) => {
    const line = presentLine(row, { head: row.entry, nested: false });
    return { key: row.key, isBeat: true, lines: [line], entryKeys: [row.key] };
  };

  rows.forEach((row) => {
    if (row.isDivider) {
      flush();
      if (row.isPhase || row.phase !== "main") {
        out.push(row);
        return;
      }
      out.push({ ...row, player: row.player ? { ...row.player, emoji: null } : row.player });
      return;
    }
    const { entry } = row;
    if (entry.type === "game:over") {
      // The result can carry the resignation or forfeit when it has no
      // separate replay stop.
      flush();
      const results = [];
      while (out.length && out.at(-1).isBeat && out.at(-1).lines.length === 1 &&
        SERVER_RESULT_TYPES.has(out.at(-1).lines[0].entry.type) && canFoldResult(out.at(-1).key, row.key)) {
        results.unshift({ key: out.at(-1).key, entry: out.pop().lines[0].entry });
      }
      out.push(presentWin(row, results));
      return;
    }
    if (beat && isAside(entry)) {
      asides.push(row);
      return;
    }
    if (beat && sameTurn(beat.head, entry) && canJoin(beat.head, beat.lines, entry)) {
      beat.lines.push(presentLine(row, { head: beat.head, nested: true }));
      return;
    }
    flush();
    beat = { head: entry, lines: [presentLine(row, { head: entry, nested: false })] };
  });
  flush();
  // "Main game" replaces the first turn divider, so it names who starts.
  out.forEach((row, index) => {
    if (!row.isPhase || row.phase !== "main") return;
    const next = out.slice(index + 1).find((candidate) => candidate.isBeat || candidate.isDivider);
    const player = next?.isBeat ? next.lines[0].tokens.find((token) => token.kind === "player") ??
      next.lines[0].entry.actorId : null;
    if (player && typeof player === "object") out[index] = { ...row, player: { ...player, emoji: null } };
  });
  // A forfeit reported after the result belongs to it, not below it.
  for (let index = out.length - 1; index > 0; index -= 1) {
    const row = out[index];
    const win = out[index - 1];
    if (win.isWin && row.isBeat && row.lines.length === 1 &&
        SERVER_RESULT_TYPES.has(row.lines[0].entry.type) && canFoldResult(row.key, win.key)) {
      const merged = presentWin({ key: win.key, turnNumber: win.turnNumber, entry: { data: { reason: win.reason } }, tokens: win.winner ? [win.winner] : [] },
        [{ key: row.key, entry: row.lines[0].entry }]);
      out.splice(index - 1, 2, { ...merged, entryKeys: [...win.entryKeys, row.key] });
    }
  }
  return out;
}

// Replay highlights the whole beat that holds the current event.
export const findGameLogGroupKey = (groups, entryKey) => {
  if (entryKey == null) return null;
  const key = String(entryKey);
  return groups.find((group) => group.entryKeys?.includes(key))?.key ?? null;
};

// Consecutive lines in a beat can share a single focus stop only when their
// replay event indices agree. Native replay may expose each consequence.
export function buildGameLogSeekRows(groups, seekIndexByKey) {
  const rows = [];
  for (const group of groups) {
    if (group.isBeat) {
      const targets = [];
      for (const line of group.lines) {
        const seekIndex = seekIndexByKey?.[line.key];
        const previous = targets.at(-1);
        if (Number.isInteger(seekIndex) && previous?.seekIndex === seekIndex) {
          previous.lines.push(line);
        } else {
          targets.push({ key: line.key, seekIndex, lines: [line] });
        }
      }
      rows.push({ ...group, targets });
      continue;
    }
    if (group.isWin) {
      const previous = rows.at(-1);
      const lastTarget = previous?.targets?.at(-1);
      const seekIndex = seekIndexByKey?.[group.key];
      if (Number.isInteger(seekIndex) && lastTarget?.seekIndex === seekIndex) {
        lastTarget.lines.push(group);
        previous.entryKeys = [...previous.entryKeys, ...group.entryKeys];
        continue;
      }
    }
    rows.push(group);
  }
  return rows;
}

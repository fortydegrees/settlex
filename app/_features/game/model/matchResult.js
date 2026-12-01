const finishCopy = {
  Resignation: ["resigned", "resignation"],
  "Disconnect Forfeit": ["disconnected", "disconnect forfeit"],
  "AFK Forfeit": ["timed out", "timeout"],
};

export function getMatchResult({ scoreboard = [], reason, viewerId, metadata = [], emojiMap = {} }) {
  const rows = scoreboard
    .map((row) => {
      const data = metadata.find((seat) => String(seat.id) === String(row.id))?.data;
      const isBot = data?.participantType === "bot" || data?.isBot || Boolean(data?.bot);
      return {
        ...row,
        emoji: emojiMap[row.id],
        seatLabel: row.id === viewerId ? "You" : isBot ? "Bot" : "",
      };
    })
    .sort((a, b) => Number(Boolean(b.isWinner)) - Number(Boolean(a.isWinner)) || b.vp - a.vp);
  const winner = rows.find((row) => row.isWinner);
  if (!winner) return { rows, reason: "", caption: "Match result" };
  const ending = finishCopy[reason];
  if (ending) {
    const other = rows.length === 2 ? rows[1] : null;
    return {
      rows,
      reason: other ? `${other.name} ${ending[0]}` : reason,
      caption: `${winner.name} wins by ${ending[1]}`,
    };
  }
  return { rows, reason: "", caption: `${winner.name} wins ${rows.map((row) => row.vp).join("–")}` };
}

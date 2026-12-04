const finishCopy = {
  Resignation: ["resigned", "resignation"],
  "Disconnect Forfeit": ["disconnected", "disconnect forfeit"],
  "AFK Forfeit": ["timed out", "timeout"],
};

export function getMatchResult({ scoreboard = [], reason, viewerId, metadata = [], emojiMap = {}, ratingResult = null }) {
  const rows = scoreboard
    .map((row) => {
      const data = metadata.find((seat) => String(seat.id) === String(row.id))?.data;
      const isBot = data?.participantType === "bot" || data?.isBot || Boolean(data?.bot);
      const isViewer = viewerId != null && String(row.id) === String(viewerId);
      const rated = ratingResult?.changes?.find((change) => String(change.seatId) === String(row.id));
      let seatLabel = isViewer ? "You" : isBot ? "Bot" : "";
      if (rated) {
        seatLabel = isViewer ? `You · rating ${rated.rating}` : `Rating ${rated.rating}`;
        if (isViewer && rated.provisional) {
          seatLabel += rated.games < 9
            ? ` · ${rated.games} of about 9 games`
            : ` · ${rated.games} rated games, provisional`;
        } else if (isViewer && rated.settled) {
          seatLabel += " · Rating settled";
        }
      }
      return {
        ...row,
        emoji: emojiMap[row.id],
        seatLabel,
        ratingChange: rated?.change,
        ratingPending: ratingResult?.status === "pending",
      };
    })
    .sort((a, b) => Number(Boolean(b.isWinner)) - Number(Boolean(a.isWinner)) || b.vp - a.vp);
  const winner = rows.find((row) => row.isWinner);
  if (!winner) return { rows, reason: "", caption: "Match result" };
  const ending = finishCopy[reason];
  if (ratingResult?.status === "aborted" && rows.length === 2) {
    const departure = `${rows[1].name} left before anyone placed a settlement`;
    return { rows, reason: `${departure}. Not rated.`, caption: "Match ended in the opening" };
  }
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

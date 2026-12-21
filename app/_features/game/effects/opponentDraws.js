// The confirmed frame can arrive before the displayed hand catches up. A
// reservation only hides its own incoming back once that frame is on screen.
export function getOpponentDevStack(total, draws, playerId, gameLogSeq) {
  const pending = draws.filter(draw => draw.playerId === String(playerId) && draw.id <= gameLogSeq);
  return {
    count: Math.max(0, total - pending.length),
    arrivals: pending.filter(draw => draw.approaching).map(draw => draw.id),
  };
}

export function reserveOpponentDraw(setDraws, playerId, id) {
  if (!setDraws || id == null) return;
  const draw = { playerId: String(playerId), id };
  const approaching = { ...draw, approaching: true };
  setDraws(current => [...current, draw]);
  return {
    approach: () => setDraws(current => current.map(item => item === draw ? approaching : item)),
    land: () => setDraws(current => current.filter(item => item !== draw && item !== approaching)),
  };
}

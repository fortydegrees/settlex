// Which moves a browser may send over the game socket.
//
// The socket-facing game definition registers every move a turn can contain,
// including the timeout moves the server plays on a player's behalf. Those are
// dispatched internally (server/dispatch/), never through a socket, so a client
// has no reason to send them.
//
// Every move the socket-facing game exposes must appear in exactly one of the
// two lists below; server/__tests__/clientMovePolicy.test.js fails otherwise, so
// adding a move to the game forces a decision here.

// Moves a player makes from the game screen.
export const CLIENT_CALLABLE_MOVES = Object.freeze([
  "readyUp",
  "rollDice",
  "placeRoad",
  "placeSettlement",
  "placeCity",
  "buyDevCard",
  "playDevCardStart",
  "setDevCardSelection",
  "confirmDevCardSelection",
  "confirmDevCardPlay",
  "placeRoadFromDevCard",
  "moveRobber",
  "discardResources",
  "maritimeTrade",
  "endTurn",
  "resign"
]);

// Moves only the server issues. The auto* moves are timeout resolutions;
// cancelDevCardPlay is registered but no client sends it.
export const SERVER_DRIVEN_MOVES = Object.freeze([
  "autoDiscard",
  "autoEndTurn",
  "autoMoveRobber",
  "autoPlaceRoad",
  "autoPlaceRoadFromDevCard",
  "autoPlaceSettlement",
  "autoResolveDevCard",
  "autoRoll",
  "cancelDevCardPlay"
]);

const clientCallable = new Set(CLIENT_CALLABLE_MOVES);

export const isClientCallableMove = (name) =>
  typeof name === "string" && clientCallable.has(name);

import { ProcessGameConfig } from "boardgame.io/dist/cjs/internal.js";
import { describe, expect, it } from "vitest";
import { ServerCatan, SocketCatan } from "../serverGame.js";
import {
  CLIENT_CALLABLE_MOVES,
  SERVER_DRIVEN_MOVES,
  isClientCallableMove
} from "../transport/clientMovePolicy.js";

const socketMoves = ProcessGameConfig(SocketCatan).moveNames;

describe("client move policy", () => {
  it("classifies every move the socket-facing game exposes, so a new move forces a decision", () => {
    expect([...CLIENT_CALLABLE_MOVES, ...SERVER_DRIVEN_MOVES].sort()).toEqual([...socketMoves].sort());
  });

  it("lets a client send the moves a player makes", () => {
    for (const name of ["readyUp", "rollDice", "placeRoad", "discardResources", "maritimeTrade", "resign", "endTurn"]) {
      expect(isClientCallableMove(name)).toBe(true);
    }
  });

  it("keeps timeout moves and server-only moves away from clients", () => {
    const serverOnly = ProcessGameConfig(ServerCatan).moveNames.filter((name) => !socketMoves.includes(name));
    expect(serverOnly.length).toBeGreaterThan(0);
    for (const name of [...serverOnly, ...socketMoves.filter((move) => move.startsWith("auto"))]) {
      expect(isClientCallableMove(name)).toBe(false);
    }
  });

  it("is not fooled by inherited property names or non-strings", () => {
    for (const name of ["constructor", "toString", "__proto__", "hasOwnProperty", "", null, undefined, 7, {}]) {
      expect(isClientCallableMove(name)).toBe(false);
    }
  });
});

import { describe, expect, it } from "vitest";
import { resolveListenAddress, resolveServerPorts } from "../runtimeConfig.js";

describe("server runtime config", () => {
  it("keeps default game and lobby ports unchanged", () => {
    expect(resolveServerPorts({})).toEqual({
      gamePort: 8000,
      lobbyApiPort: 8080
    });
  });

  it("allows live smoke tests to run on explicit alternate ports", () => {
    expect(
      resolveServerPorts({
        SETTLEHEX_GAME_SERVER_PORT: "18000",
        SETTLEHEX_LOBBY_API_PORT: "18080"
      })
    ).toEqual({
      gamePort: 18000,
      lobbyApiPort: 18080
    });
  });
});

it("can restrict a private preview listener to loopback", () => {
  expect(resolveListenAddress(8147, {})).toBe(8147);
  expect(resolveListenAddress(8147, { SETTLEHEX_BIND_HOST: "127.0.0.1" })).toEqual({
    port: 8147, host: "127.0.0.1",
  });
});

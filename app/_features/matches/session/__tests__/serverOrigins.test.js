import { afterEach, describe, expect, it, vi } from "vitest";

const ORIGINAL_NODE_ENV = process.env.NODE_ENV;
const ORIGINAL_GAME_SERVER_ORIGIN = process.env.NEXT_PUBLIC_GAME_SERVER_ORIGIN;
const ORIGINAL_WINDOW = global.window;

const setWindowLocation = (location) => {
  global.window = { location };
};

const loadServerOrigins = async () => {
  vi.resetModules();
  return import("../serverOrigins.js");
};

afterEach(() => {
  vi.unstubAllEnvs();
  process.env.NODE_ENV = ORIGINAL_NODE_ENV;

  if (ORIGINAL_GAME_SERVER_ORIGIN == null) {
    delete process.env.NEXT_PUBLIC_GAME_SERVER_ORIGIN;
  } else {
    process.env.NEXT_PUBLIC_GAME_SERVER_ORIGIN = ORIGINAL_GAME_SERVER_ORIGIN;
  }

  if (ORIGINAL_WINDOW === undefined) {
    delete global.window;
  } else {
    global.window = ORIGINAL_WINDOW;
  }
});

describe("serverOrigins", () => {
  it("uses the custom local lobby listener independently of the game socket", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_GAME_SERVER_ORIGIN", "http://localhost:8029");
    vi.stubEnv("NEXT_PUBLIC_LOBBY_SERVER_ORIGIN", "http://localhost:8129");
    try {
      const { getGameServerOrigin, getLobbyServerOrigin } = await loadServerOrigins();
      expect(getLobbyServerOrigin()).toBe("http://localhost:8129");
      expect(getGameServerOrigin()).toBe("http://localhost:8029");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("uses the configured public origin for lobby and game clients", async () => {
    process.env.NODE_ENV = "production";
    process.env.NEXT_PUBLIC_GAME_SERVER_ORIGIN = "https://settlex.example";

    const { getGameServerOrigin, getLobbyServerOrigin } =
      await loadServerOrigins();

    expect(getLobbyServerOrigin()).toBe("https://settlex.example");
    expect(getGameServerOrigin()).toBe("https://settlex.example");
  });

  it("uses same-origin in production when no explicit origin is configured", async () => {
    delete process.env.NEXT_PUBLIC_GAME_SERVER_ORIGIN;
    process.env.NODE_ENV = "production";
    setWindowLocation({
      origin: "http://145.241.244.120",
      protocol: "http:",
      hostname: "145.241.244.120"
    });

    const { getGameServerOrigin, getLobbyServerOrigin } =
      await loadServerOrigins();

    expect(getLobbyServerOrigin()).toBe("http://145.241.244.120");
    expect(getGameServerOrigin()).toBe("http://145.241.244.120");
  });

  it("keeps the local API listener separate from the configured game transport", async () => {
    vi.stubEnv("NEXT_PUBLIC_LOBBY_SERVER_ORIGIN", "");
    process.env.NEXT_PUBLIC_GAME_SERVER_ORIGIN = "http://localhost:8000";
    process.env.NODE_ENV = "development";
    setWindowLocation({
      origin: "http://localhost:3000",
      protocol: "http:",
      hostname: "localhost"
    });

    const { getGameServerOrigin, getLobbyServerOrigin } =
      await loadServerOrigins();

    expect(getLobbyServerOrigin()).toBe("http://localhost:8080");
    expect(getGameServerOrigin()).toBe("http://localhost:8000");
  });

  it("sends clock and presence requests to the chosen local lobby port", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_LOBBY_SERVER_ORIGIN", "http://127.0.0.1:8147");
    vi.stubEnv("NEXT_PUBLIC_GAME_SERVER_ORIGIN", "http://127.0.0.1:8047");
    const { getGameServerOrigin, getLobbyServerOrigin } = await loadServerOrigins();
    expect(getLobbyServerOrigin()).toBe("http://127.0.0.1:8147");
    expect(getGameServerOrigin()).toBe("http://127.0.0.1:8047");
  });
});

import { getPool } from "../db/getPool.js";

// Postgres channel the lobby store notifies on, with the lobby id as payload.
// NOTIFY is sent inside the write's transaction, so it goes out only if the
// write commits, and reaches every web process listening on the database.
export const LOBBY_EVENTS_CHANNEL = "settlehex_lobby";

const RECONNECT_DELAYS_MS = [500, 1000, 2000, 5000, 10000];

// One LISTEN connection per process, shared by every open lobby stream.
// `subscribe(lobbyId, listener)` calls `listener()` whenever that lobby may have
// changed. After a lost connection is re-established, every listener is called
// once, since notifications sent while it was down are gone.
export function createLobbyEventHub({
  connect = () => getPool().connect(),
  channel = LOBBY_EVENTS_CHANNEL,
  logger = console,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
} = {}) {
  const listeners = new Map();
  let client = null;
  let connecting = null;
  let retryTimer = null;
  let attempt = 0;
  let hasConnected = false;

  const subscriberCount = () => [...listeners.values()].reduce((total, set) => total + set.size, 0);

  const notify = (lobbyId) => {
    for (const listener of listeners.get(lobbyId) ?? []) {
      try {
        listener();
      } catch (error) {
        logger.warn?.("[lobby-events] listener failed", error);
      }
    }
  };

  const notifyAll = () => {
    for (const lobbyId of listeners.keys()) notify(lobbyId);
  };

  const scheduleReconnect = () => {
    if (retryTimer || subscriberCount() === 0) return;
    const delay = RECONNECT_DELAYS_MS[Math.min(attempt, RECONNECT_DELAYS_MS.length - 1)];
    attempt += 1;
    retryTimer = setTimer(() => {
      retryTimer = null;
      void ensureListening();
    }, delay);
  };

  const dropClient = (current) => {
    if (client !== current) return;
    client = null;
    current.removeAllListeners?.("notification");
    try {
      current.release?.(true);
    } catch {
      // Already gone.
    }
    scheduleReconnect();
  };

  const ensureListening = async () => {
    if (client || connecting || subscriberCount() === 0) return connecting;
    connecting = (async () => {
      let current = null;
      try {
        current = await connect();
        current.on("notification", (message) => {
          if (message.channel === channel && message.payload) notify(message.payload);
        });
        current.on("error", (error) => {
          logger.warn?.("[lobby-events] listen connection lost", error?.message ?? error);
          dropClient(current);
        });
        current.on("end", () => dropClient(current));
        await current.query(`LISTEN ${channel}`);
        client = current;
        attempt = 0;
        if (hasConnected) notifyAll();
        hasConnected = true;
      } catch (error) {
        logger.warn?.("[lobby-events] couldn't listen for lobby changes", error?.message ?? error);
        if (current) {
          try {
            current.release?.(true);
          } catch {
            // Already gone.
          }
        }
        scheduleReconnect();
      } finally {
        connecting = null;
      }
    })();
    return connecting;
  };

  // With nobody watching, give the connection back to the pool.
  const stopIfIdle = () => {
    if (subscriberCount() > 0) return;
    if (retryTimer) {
      clearTimer(retryTimer);
      retryTimer = null;
    }
    if (client) {
      const current = client;
      client = null;
      hasConnected = false;
      current.removeAllListeners?.("notification");
      current
        .query(`UNLISTEN ${channel}`)
        .catch(() => {})
        .finally(() => current.release?.());
    }
  };

  return {
    subscribe(lobbyId, listener) {
      if (!listeners.has(lobbyId)) listeners.set(lobbyId, new Set());
      listeners.get(lobbyId).add(listener);
      void ensureListening();
      return () => {
        const set = listeners.get(lobbyId);
        set?.delete(listener);
        if (set?.size === 0) listeners.delete(lobbyId);
        stopIfIdle();
      };
    },
    // For tests and diagnostics.
    get listening() {
      return Boolean(client);
    },
    ready: () => connecting ?? Promise.resolve(),
  };
}

let defaultHub = null;
export const getDefaultLobbyEventHub = () => {
  defaultHub ??= createLobbyEventHub();
  return defaultHub;
};

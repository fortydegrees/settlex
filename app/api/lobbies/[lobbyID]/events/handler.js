import { getDefaultLobbyEventHub } from "../../../../../lib/server/lobbies/lobbyEvents.js";
import { LOBBY_STATUS } from "../../../../../lib/shared/lobbyState.js";
import {
  getDefaultLobbyService,
  lobbyErrorResponse,
  readSessionAccount,
} from "../../handler.js";
import { requireLobbyId } from "../handler.js";

// How often an open stream re-reads the lobby without being told to. It is the
// seat's check-in while the page is open, and catches "Away" (which is a matter
// of time, not of any write) and any change a lost listener missed.
export const LOBBY_STREAM_TICK_MS = 15_000;

const STREAM_HEADERS = {
  "Content-Type": "text/event-stream; charset=utf-8",
  // no-transform keeps proxies from compressing and buffering the stream.
  "Cache-Control": "no-cache, no-store, no-transform",
  Connection: "keep-alive",
  "X-Accel-Buffering": "no",
};

// Server-sent events for one lobby, as the viewer sees it: the lobby now, then
// again every time it changes. The stream ends once the lobby has started or
// closed, after sending that final state.
export const createLobbyEventsRoute =
  ({
    getSessionAccount,
    getService = getDefaultLobbyService,
    getHub = getDefaultLobbyEventHub,
    now = () => new Date(),
    tickMs = LOBBY_STREAM_TICK_MS,
    setTicker = setInterval,
    clearTicker = clearInterval,
  } = {}) =>
  async (request, { params } = {}) => {
    let lobbyId;
    let account;
    let first;
    try {
      lobbyId = requireLobbyId((await params)?.lobbyID);
      account = await readSessionAccount(request, getSessionAccount);
      first = await getService().get({ lobbyId, account, now: now() });
    } catch (error) {
      return lobbyErrorResponse(error, "Failed to load the lobby.");
    }

    const encoder = new TextEncoder();
    let controller = null;
    let closed = false;
    let lastSent = null;
    let unsubscribe = () => {};
    let ticker = null;
    let reading = false;
    let readAgain = false;

    const write = (text) => {
      if (closed) return;
      try {
        controller.enqueue(encoder.encode(text));
      } catch {
        close();
      }
    };

    const close = () => {
      if (closed) return;
      closed = true;
      if (ticker !== null) clearTicker(ticker);
      unsubscribe();
      try {
        controller?.close();
      } catch {
        // Already closed by the client.
      }
    };

    const send = (lobby) => {
      const data = JSON.stringify(lobby);
      if (data !== lastSent) {
        lastSent = data;
        write(`event: lobby\ndata: ${data}\n\n`);
      }
      if (lobby.status !== LOBBY_STATUS.OPEN) close();
    };

    // One read at a time; changes that arrive meanwhile fold into one more read.
    const refresh = async () => {
      if (closed) return;
      if (reading) {
        readAgain = true;
        return;
      }
      reading = true;
      try {
        do {
          readAgain = false;
          try {
            send(await getService().get({ lobbyId, account, now: now() }));
          } catch (error) {
            if (error?.status === 404) close();
            // Anything else is passing: the next change or tick tries again.
          }
        } while (readAgain && !closed);
      } finally {
        reading = false;
      }
    };

    const stream = new ReadableStream({
      start(streamController) {
        controller = streamController;
        write("retry: 2000\n\n");
        send(first);
        if (closed) return;
        unsubscribe = getHub().subscribe(lobbyId, () => void refresh());
        ticker = setTicker(() => {
          write(": still here\n\n");
          void refresh();
        }, tickMs);
        request.signal?.addEventListener?.("abort", close);
      },
      cancel() {
        close();
      },
    });

    return new Response(stream, { headers: STREAM_HEADERS });
  };

export const GET = createLobbyEventsRoute();

import { act, startTransition, Suspense, use, useLayoutEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { TableNavigationProvider, useTableNavigation } from "../lobby/TableNavigation";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { expect, fn, userEvent, waitFor, within } from "@storybook/test";
import { useLobbyHomeActions } from "../lobby/useLobbyHomeActions";
import { HomeTableClient } from "../../home/HomeTableClient";
import { MatchAlertContext } from "../alerts/MatchAlertProvider";
import { matchAlertFixtures } from "../../dev/storybook/accountFixtures";
import { readLastActiveMatch, writeLastActiveMatch } from "../session/activeMatchStorage";
import { tabAttention } from "../../../../lib/client/tabAttention";
import { consumeGameStartTransition, markGameStartTransition } from "../../game/effects/gameStartTransition";

const meta = {
  title: "Game State/Public Matchmaking/Lifecycle",
  render: () => <>
    <div data-testid="public-search-root" />
    <output data-testid="lifecycle-result">Waiting for lifecycle assertions</output>
  </>,
  parameters: { controls: { disable: true } },
};
export default meta;
const reportPlay = exercise => async context => {
  const status = within(context.canvasElement).getByTestId("lifecycle-result");
  status.textContent = "Running lifecycle assertions";
  try {
    await exercise(context);
    status.textContent = "All lifecycle assertions passed";
  } catch (error) {
    status.textContent = `Lifecycle assertion failed: ${error.message}`;
    throw error;
  }
};
const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
};
const jsonResponse = value => ({ ok: true, json: async () => value });
const account = { id: "synthetic-account", status: "claimed", currentUsername: "Ada", avatarEmoji: "😀", avatarColor: "teal" };
const waitingSeat = body => ({ matchID: "waiting-duel", playerID: "0", playerCredentials: body.requestedCredentials, createdNewPublicDuel: true });
const filledMatch = { matchID: "filled-duel", playerID: "1", playerCredentials: "synthetic-assigned-seat", createdNewPublicDuel: false };

// Real React DOM owns all rendering/effect cleanup. Only external API responses,
// router navigation, alert requests and the wall/interval clock are controlled.
function PendingRoute({ children, router, ready }) {
  const [path, setPath] = useState(null);
  useLayoutEffect(() => {
    router.push.mockImplementation(href => startTransition(() => setPath(href)));
  }, [router]);
  if (!path) return children;
  use(ready);
  return <output>{path}</output>;
}

function LeaveForHome() {
  const open = useTableNavigation();
  return <button onClick={() => open("/", <HomeTableClient initialAccount={account} initialBotOpponents={[]} />)}>Leave</button>;
}

function DelayedHomeRoute({ router, ready }) {
  const [path, setPath] = useState("/lobby/fixture");
  useLayoutEffect(() => {
    router.push.mockImplementation(href => startTransition(async () => {
      await ready;
      startTransition(() => setPath(href));
    }));
  }, [ready, router]);
  return <PathnameContext.Provider value={path}>
    <output data-testid="committed-path">{path}</output>
    <TableNavigationProvider>
      {path === "/" ? <HomeTableClient initialAccount={account} initialBotOpponents={[]} /> : <LeaveForHome />}
    </TableNavigationProvider>
  </PathnameContext.Provider>;
}

async function withLobby(canvasElement, exercise, {
  initialAccount = account, home = false, routeReady = null, returnReady = null,
  initialBotOpponents = [], restoredAccount = initialAccount, restoredBotOpponents = [],
} = {}) {
  const host = within(canvasElement).getByTestId("public-search-root");
  const root = createRoot(host);
  const oldFetch = window.fetch;
  const oldActEnvironment = globalThis.IS_REACT_ACT_ENVIRONMENT;
  const oldStorage = new Map(Object.keys(localStorage).map(key => [key, localStorage.getItem(key)]));
  Object.keys(localStorage).filter(key => key.startsWith("settlehex:")).forEach(key => localStorage.removeItem(key));
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let lobby;
  let actionResult;
  let mounted = true;
  const events = [];
  const marks = [];
  const transitionKey = "settlehex:game-start-transition";
  const oldTransition = sessionStorage.getItem(transitionKey);
  sessionStorage.removeItem(transitionKey);
  const requests = [];
  const router = { push: fn(href => events.push(["navigate", href])), replace: fn(), back: fn(), forward: fn(), refresh: fn(), hmrRefresh: fn(), prefetch: fn() };
  const alerts = {
    requestAnnouncement: fn(async matchID => events.push(["announce", matchID])),
    refresh: fn(async () => {}),
    detachCurrentBrowser: fn(async () => ({ safeToSignOut: true })),
    completeMatchAlertSignOut: fn(),
    display: matchAlertFixtures.off, loading: false, error: "",
    enable: fn(), disable: fn(), resume: fn(),
  };
  const markGameStart = fn(matchID => {
    marks.push({ matchID, title: document.title });
    markGameStartTransition({ matchID });
    events.push(["mark", matchID]);
  });
  const api = { restoreAccount: async () => restoredAccount, respond: async (route, init, body) => {
    if (route === "/api/matches/bot-opponents") return { opponents: restoredBotOpponents };
    if (init.method === "POST") return waitingSeat(body);
    if (init.method === "DELETE") return { status: "cancelled" };
    return { players: [{ id: 0, name: "Ada" }, { id: 1, name: null }] };
  } };
  window.fetch = fn(async (route, init = {}) => {
    if (route === "/api/auth/options") return jsonResponse({ emailPassword: true, socialProviders: [] });
    if (route === "/api/account/me") return jsonResponse({ account: await api.restoreAccount() });
    if (route === "/api/account/logout") return jsonResponse({ ok: true });
    const body = init.body ? JSON.parse(init.body) : null;
    requests.push({ route, method: init.method ?? "GET", body });
    const value = await api.respond(route, init, body);
    return value instanceof Response || typeof value?.ok === "boolean" ? value : jsonResponse(value);
  });
  function Probe() {
    lobby = useLobbyHomeActions({ initialAccount, onGameStartTransition: markGameStart });
    const controls = {
      "Find online": lobby.actions.playOnline,
      "Play vs Bot": lobby.actions.playBot,
      "Cancel search": lobby.overlays.cancelSearch,
      "Sign out": lobby.actions.signOut,
    };
    return <>
      <output aria-label="Lobby state">{JSON.stringify({ searchState: lobby.searchState, elapsed: lobby.searchElapsedSeconds, error: lobby.error, isBusy: lobby.isBusy })}</output>
      {Object.entries(controls).map(([name, action]) => <button key={name} onClick={() => { actionResult = action(); }}>{name}</button>)}
    </>;
  }
  const view = {
    api, router, alerts, events, marks, requests,
    get lobby() { return lobby; },
    get actionResult() { return actionResult; },
    click: name => act(async () => within(host).getByRole("button", { name, exact: true }).click()),
    settle: respond => act(async () => { respond(); }),
    unmount: async () => {
      if (!mounted) return;
      await act(async () => root.unmount());
      mounted = false;
    },
  };
  try {
    await act(async () => root.render(
      <AppRouterContext.Provider value={router}>
        <MatchAlertContext.Provider value={alerts}>
          {returnReady ? <DelayedHomeRoute router={router} ready={returnReady} /> : routeReady ? (
            <Suspense fallback={null}>
              <PendingRoute router={router} ready={routeReady}>
                <HomeTableClient initialAccount={initialAccount} initialBotOpponents={initialBotOpponents} />
              </PendingRoute>
            </Suspense>
          ) : home ? <HomeTableClient initialAccount={initialAccount} initialBotOpponents={initialBotOpponents} /> : <Probe />}
        </MatchAlertContext.Provider>
      </AppRouterContext.Provider>
    ));
    await exercise(view);
  } finally {
    await view.unmount();
    window.fetch = oldFetch;
    if (oldTransition === null) sessionStorage.removeItem(transitionKey);
    else sessionStorage.setItem(transitionKey, oldTransition);
    Object.keys(localStorage).filter(key => key.startsWith("settlehex:")).forEach(key => localStorage.removeItem(key));
    oldStorage.forEach((value, key) => localStorage.setItem(key, value));
    globalThis.IS_REACT_ACT_ENVIRONMENT = oldActEnvironment;
  }
}

export const CreateWhileNavigating = {
  play: reportPlay(async ({ canvasElement }) => {
    for (const [label, route, response, href] of [
      [/^Play vs Bot/, "/api/matches/create", { matchID: "created-match", playerID: "0", playerCredentials: "test-seat" }, "/g/created-match"],
      [/^Play a Friend/, "/api/lobbies", { lobby: { id: "created-lobby", seats: [], settings: {} }, lobbyUrl: "/lobby/created-lobby" }, "/lobby/created-lobby"],
    ]) {
      const ready = deferred();
      await withLobby(canvasElement, async view => {
        view.api.respond = () => response;
        const control = within(canvasElement).getByRole("button", { name: label });
        await act(async () => control.click());
        expect(view.router.push).toHaveBeenCalledWith(href);
        if (route === "/api/lobbies") expect(control).not.toBeInTheDocument();
        else expect(control).toBeDisabled();
        await act(async () => control.click());
        expect(view.requests.filter(request => request.route === route)).toHaveLength(1);
        await view.settle(() => ready.resolve());
        expect(within(canvasElement).getByText(href)).toBeVisible();
      }, { routeReady: ready.promise, initialBotOpponents: [nativeBot] });
    }
  }),
};
export const SearchWhileReturningHome = {
  play: reportPlay(async ({ canvasElement }) => {
    const route = deferred();
    await withLobby(canvasElement, async view => {
      const screen = within(canvasElement.ownerDocument.body);
      await view.click("Leave");
      const online = screen.getByRole("button", { name: /Ranked 1v1/ });
      await act(async () => online.click());
      expect(screen.getByTestId("committed-path")).toHaveTextContent("/lobby/fixture");
      await waitFor(() => expect(screen.getByRole("dialog", { name: /Finding a table/ })).toBeVisible());
      await view.settle(() => route.resolve());
      expect(screen.getByTestId("committed-path").textContent).toBe("/");
      expect(online).toBeInTheDocument();
      expect(online).toHaveAttribute("aria-busy", "true");
      await waitFor(() => expect(screen.getByRole("dialog", { name: /Finding a table/ })).toBeVisible());
      expect(view.requests.filter(request => request.method === "POST")).toHaveLength(1);
    }, { returnReady: route.promise });
  }),
};

export const DelayedLobbyCreation = {
  play: reportPlay(async ({ canvasElement }) => withLobby(canvasElement, async view => {
    const screen = within(canvasElement.ownerDocument.body);
    const response = deferred();
    view.api.respond = () => response.promise;
    await act(async () => screen.getByRole("button", { name: /Play a Friend/ }).click());
    expect(screen.getByRole("heading", { name: "Ada’s lobby" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Start game" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Copy invite link" })).toBeDisabled();
    expect(screen.getByRole("complementary", { name: "Lobby chat" })).toBeVisible();
    // Hold creation beyond the former delayed spinner. The room keeps its normal action.
    await new Promise(resolve => setTimeout(resolve, 650));
    expect(screen.getByRole("button", { name: "Start game" })).not.toHaveAttribute("aria-busy", "true");
    const first = view.requests.find(request => request.route === "/api/lobbies");
    await view.settle(() => response.reject(new TypeError("connection lost")));
    await waitFor(() => expect(screen.getByText("connection lost")).toBeVisible());
    view.api.respond = () => ({ lobby: { id: "created-lobby", seats: [], settings: {} }, lobbyUrl: "/lobby/created-lobby" });
    await act(async () => screen.getByRole("button", { name: "Try again" }).click());
    expect(view.requests.at(-1).body.requestId).toBe(first.body.requestId);
    expect(view.router.push).toHaveBeenCalledWith("/lobby/created-lobby");
  }, { home: true })),
};

async function withClock(exercise) {
  const old = { now: Date.now, setInterval: window.setInterval, clearInterval: window.clearInterval, setTimeout: window.setTimeout, clearTimeout: window.clearTimeout };
  let now = 1000;
  let id = 1_000_000;
  const intervals = new Map();
  const timeouts = new Map();
  Date.now = () => now;
  window.setInterval = (callback, delay, ...args) => {
    if (delay !== 1000 && delay !== 1500) return old.setInterval.call(window, callback, delay, ...args);
    intervals.set(++id, { callback, delay }); return id;
  };
  window.clearInterval = handle => { if (!intervals.delete(handle)) old.clearInterval.call(window, handle); };
  window.setTimeout = (callback, delay, ...args) => {
    if (delay !== 2000) return old.setTimeout.call(window, callback, delay, ...args);
    timeouts.set(++id, { callback, at: now + delay }); return id;
  };
  window.clearTimeout = handle => { if (!timeouts.delete(handle)) old.clearTimeout.call(window, handle); };
  try {
    await exercise({ intervals, timeouts,
      advance: milliseconds => act(async () => {
        now += milliseconds;
        for (const { callback } of [...intervals.values()]) callback();
        for (const [handle, timer] of [...timeouts]) {
          if (timer.at <= now) { timeouts.delete(handle); timer.callback(); }
        }
      }),
    });
  } finally {
    Date.now = old.now;
    window.setInterval = old.setInterval; window.clearInterval = old.clearInterval;
    window.setTimeout = old.setTimeout; window.clearTimeout = old.clearTimeout;
  }
}

// Exercise the real controller's background-tab metadata effect without
// depending on whether the test runner's browser happens to be foregrounded.
async function withHiddenDocument(exercise) {
  const oldHidden = Object.getOwnPropertyDescriptor(document, "hidden");
  let hidden = true;
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  try {
    await exercise();
  } finally {
    hidden = false;
    tabAttention.syncVisibility();
    if (oldHidden) Object.defineProperty(document, "hidden", oldHidden);
    else delete document.hidden;
  }
}

export const WaitingAndAnnouncements = {
  play: reportPlay(async ({ canvasElement, step }) => withHiddenDocument(() => withClock(clock => withLobby(canvasElement, async view => {
    await step("A waiting seat persists credentials and advances elapsed time without navigating", async () => {
      await view.click("Find online");
      expect(view.lobby.searchState).toMatchObject({ matchID: "waiting-duel", playerID: "0", phase: "searching", createdNewPublicDuel: true });
      expect(view.lobby.searchElapsedSeconds).toBe(0);
      expect(view.lobby.isBusy).toBe(true);
      expect(localStorage.getItem("settlehex:lobby:credentials:waiting-duel:0")).toBe(view.requests[0].body.requestedCredentials);
      expect(readLastActiveMatch()).toMatchObject({ matchID: "waiting-duel", playerID: "0", playerName: "Ada" });
      expect(view.router.push).not.toHaveBeenCalled();
      await clock.advance(1000);
      expect(view.lobby.searchElapsedSeconds).toBe(1);
      expect(view.alerts.requestAnnouncement).not.toHaveBeenCalled();
      view.alerts.requestAnnouncement.mockRejectedValueOnce(new Error("alerts offline"));
      await clock.advance(1000);
      expect(view.alerts.requestAnnouncement).toHaveBeenCalledWith("waiting-duel");
      expect(view.lobby.searchState.phase).toBe("searching");
      expect(view.router.push).not.toHaveBeenCalled();
      await clock.advance(1000);
      expect(view.alerts.requestAnnouncement).toHaveBeenCalledOnce();
    });
    await step("A filled poll requests attention, arms the board, then navigates and clears pending announcements", async () => {
      view.router.push.mockImplementation(href => {
        expect(document.title).toBe("🔔 Match found · SettleHex");
        expect(document.head.querySelector('link[rel~="icon"]').getAttribute("href")).toBe("/match-alert-bell.svg");
        expect(consumeGameStartTransition({ matchID: "waiting-duel" })).toBe(true);
        expect(consumeGameStartTransition({ matchID: "waiting-duel" })).toBe(false);
        view.events.push(["navigate", href]);
      });
      view.api.respond = async () => ({ players: [{ id: 0, name: "Ada" }, { id: 1, name: "Bea" }] });
      await clock.advance(1500);
      expect(view.lobby.searchState.phase).toBe("matchFound");
      expect(view.marks).toEqual([{ matchID: "waiting-duel", title: "🔔 Match found · SettleHex" }]);
      expect(view.events.slice(-2)).toEqual([["mark", "waiting-duel"], ["navigate", "/g/waiting-duel"]]);
      expect(clock.timeouts.size).toBe(0);
    });
  })))),
};

export const CommittedAndAmbiguousResults = {
  play: reportPlay(async ({ canvasElement, step }) => {
    for (const lostResponse of [false, true]) {
      await step(lostResponse ? "Recover a committed seat after a lost POST response" : "Enter an immediately filled seat", async () => withLobby(canvasElement, async view => {
        view.api.respond = async (_route, init) => {
          if (lostResponse && init.method === "POST") throw new TypeError("response lost after commit");
          return init.method === "DELETE" ? { status: "match_found", ...filledMatch } : filledMatch;
        };
        view.router.push.mockImplementation(href => {
          expect(localStorage.getItem("settlehex:lobby:credentials:filled-duel:1")).toBe("synthetic-assigned-seat");
          expect(readLastActiveMatch()).toMatchObject({ matchID: "filled-duel", playerID: "1", playerName: "Ada" });
          view.events.push(["navigate", href]);
        });
        await view.click("Find online");
        expect(view.lobby.searchState.phase).toBe("matchFound");
        expect(view.events).toEqual([["mark", "filled-duel"], ["navigate", "/g/filled-duel"]]);
        expect(view.requests.map(request => request.method)).toEqual(lostResponse ? ["POST", "DELETE"] : ["POST"]);
        expect(view.requests[0]).toMatchObject({ route: "/api/matches/matchmake", body: { modeId: "duel" } });
        expect(view.requests[0].body.requestId).toMatch(/^[a-f0-9]{48}$/);
        if (lostResponse) expect(view.requests[1].body).toEqual(view.requests[0].body);
      }));
    }
    for (const outcome of ["network", "server-error", "unrecognized-response"]) {
      await step(`An uncertain ${outcome} outcome keeps search busy until cancellation is confirmed`, async () => withLobby(canvasElement, async view => {
        view.api.respond = async () => {
          if (outcome === "network") throw new TypeError("offline");
          if (outcome === "server-error") return { ok: false, status: 503, statusText: "Unavailable", json: async () => ({ error: "temporarily unavailable" }) };
          return {};
        };
        await view.click("Find online");
        expect(view.lobby.searchState).not.toBeNull();
        expect(view.lobby.error).toContain("Still checking");
        await view.click("Cancel search");
        expect(await view.actionResult).toBe(false);
        expect(view.lobby.searchState).not.toBeNull();
        expect(view.lobby.isBusy).toBe(true);
        expect(view.lobby.searchState.phase).toBe("cancelUnconfirmed");
        expect(view.requests.map(request => request.method)).toEqual(["POST", "DELETE", "DELETE"]);
        expect(view.requests.every(request => request.route === "/api/matches/matchmake")).toBe(true);
        expect(view.router.push).not.toHaveBeenCalled();
      }));
    }
  }),
};

export const CancellationRacesAndStorage = {
  play: reportPlay(async ({ canvasElement, step }) => withClock(async clock => {
    await step("A late Cancel preserves a filled duel and suppresses duplicate cancellation", async () => withLobby(canvasElement, async view => {
      const cancellation = deferred();
      view.api.respond = async (_route, init, body) => init.method === "DELETE" ? cancellation.promise : waitingSeat(body);
      await view.click("Find online");
      const identity = view.requests[0].body;
      await view.click("Cancel search");
      expect(view.lobby.isSearchCancelPending).toBe(true);
      await view.click("Cancel search");
      expect(await view.actionResult).toBe(false);
      expect(view.requests.map(request => request.method)).toEqual(["POST", "DELETE"]);
      expect(view.requests[1].body).toEqual(identity);
      await view.settle(() => cancellation.resolve({ status: "match_found", ...filledMatch }));
      expect(view.lobby.isSearchCancelPending).toBe(false);
      expect(view.lobby.searchState).toMatchObject({ matchID: "filled-duel", playerID: "1", phase: "matchFound" });
      expect(readLastActiveMatch()).toMatchObject({ matchID: "filled-duel", playerID: "1" });
      expect(view.events.slice(-2)).toEqual([["mark", "filled-duel"], ["navigate", "/g/filled-duel"]]);
      expect(clock.timeouts.size).toBe(0);
    }));
    for (const saved of [{ matchID: "waiting-duel", playerID: "0" }, { matchID: "waiting-duel", playerID: "1" }, { matchID: "other-duel", playerID: "0" }]) {
      await step(`Confirmed release only clears its matching stored seat (${saved.matchID}/${saved.playerID})`, async () => withLobby(canvasElement, async view => {
        await view.click("Find online");
        writeLastActiveMatch(localStorage, saved);
        await view.click("Cancel search");
        expect(await view.actionResult).toBe(true);
        expect(view.lobby.searchState).toBeNull();
        expect(view.lobby.searchElapsedSeconds).toBe(0);
        expect(view.lobby.isSearchCancelPending).toBe(false);
        if (saved.matchID === "waiting-duel" && saved.playerID === "0") expect(readLastActiveMatch()).toBeNull();
        else expect(readLastActiveMatch()).toMatchObject(saved);
        expect(clock.timeouts.size).toBe(0);
        expect(view.router.push).not.toHaveBeenCalled();
      }));
    }
    await step("A stale POST and a poll completing after cancellation cannot restore or enter the search", async () => withLobby(canvasElement, async view => {
      const firstPost = deferred();
      const latePoll = deferred();
      let posts = 0;
      view.api.respond = async (_route, init, body) => {
        if (init.method === "POST") return ++posts === 1 ? firstPost.promise : waitingSeat(body);
        if (init.method === "DELETE") return { status: "cancelled" };
        return latePoll.promise;
      };
      await view.click("Find online");
      await view.click("Cancel search");
      await view.settle(() => firstPost.resolve(filledMatch));
      expect(view.lobby.searchState).toBeNull();
      expect(view.router.push).not.toHaveBeenCalled();
      await view.click("Find online");
      await clock.advance(1500);
      await view.click("Cancel search");
      await view.settle(() => latePoll.resolve({ players: [{ name: "Ada" }, { name: "Bea" }] }));
      expect(view.lobby.searchState).toBeNull();
      expect(view.router.push).not.toHaveBeenCalled();
    }));
  })),
};

// Simulate returning from a provider with a brand-new account, before
// the first ranked game. No requests go to a real sign-in provider.
export const RankedProfileSetup = {
  play: reportPlay(async ({ canvasElement, step }) => {
    const previousHref = window.location.href;
    try {
      for (const dismiss of [false, true]) {
        const callback = new URL(previousHref);
        callback.searchParams.set("setupProfile", "1");
        callback.searchParams.set("playOnline", "1");
        window.history.replaceState(window.history.state, "", callback);
        await step(dismiss ? "Dismissing setup cancels ranked" : "Saving starts one ranked search", async () => {
          await withLobby(canvasElement, async view => {
            const screen = within(canvasElement.ownerDocument.body);
            const dialog = within(await screen.findByRole("dialog", { name: "Your profile" }));
            const queued = () => view.requests.filter(request => request.route === "/api/matches/matchmake");
            expect(queued()).toHaveLength(0);
            if (dismiss) {
              await act(async () => dialog.getByRole("button", { name: "Close" }).click());
            } else {
              const name = dialog.getByRole("textbox", { name: /Username/ });
              expect(name).toHaveValue("");
              await act(async () => userEvent.type(name, account.currentUsername));
              const pending = deferred();
              const respond = view.api.respond;
              view.api.respond = (route, init, body) =>
                init.method === "PATCH" ? pending.promise : respond(route, init, body);
              await act(async () => dialog.getByRole("button", { name: "Save and play" }).click());
              expect(queued()).toHaveLength(0);
              await view.settle(() => pending.resolve({ account }));
            }
            expect(new URL(window.location.href).searchParams.has("setupProfile")).toBe(false);
            expect(queued()).toHaveLength(dismiss ? 0 : 1);
          }, { home: true });
        });
      }
    } finally {
      window.history.replaceState(window.history.state, "", previousHref);
    }
  }),
};

export const IdentityAndCleanup = {
  play: reportPlay(async ({ canvasElement, step }) => withClock(async clock => {
    for (const initialAccount of [null, { ...account, status: "guest" }]) {
      await step("Playing ranked opens account entry before sending matchmaking", async () => withLobby(canvasElement, async view => {
        await view.click("Find online");
        expect(view.lobby.entryModal).toMatchObject({ open: true, ranked: true });
        expect(view.lobby.searchState).toBeNull();
        await view.settle(() => view.lobby.overlays.closeEntryModal());
        expect(view.lobby.entryModal.open).toBe(false);
        expect(view.requests).toEqual([]);
      }, { initialAccount }));
    }
    await step("Successful sign-out invalidates an in-flight search and clears its announcement", async () => withLobby(canvasElement, async view => {
      const pending = deferred();
      view.api.respond = async () => pending.promise;
      await view.click("Find online");
      await view.click("Sign out");
      expect(view.lobby.account).toBeNull();
      expect(view.lobby.searchState).toBeNull();
      await view.settle(() => pending.resolve(filledMatch));
      expect(view.router.push).not.toHaveBeenCalled();
      expect(clock.timeouts.size).toBe(0);
    }));
    await step("Unmount clears elapsed, poll and announcement timers and ignores late POST/poll results", async () => {
      for (const waiting of [false, true]) {
        await withLobby(canvasElement, async view => {
          const pending = deferred();
          view.api.respond = async (_route, init, body) => init.method === "POST" && waiting ? waitingSeat(body) : pending.promise;
          await view.click("Find online");
          if (waiting) await clock.advance(1500);
          await view.unmount();
          expect(clock.intervals.size).toBe(0);
          expect(clock.timeouts.size).toBe(0);
          await view.settle(() => pending.resolve(waiting ? { players: [{ name: "Ada" }, { name: "Bea" }] } : filledMatch));
          expect(view.router.push).not.toHaveBeenCalled();
          expect(view.alerts.requestAnnouncement).not.toHaveBeenCalled();
        });
      }
    });
  })),
};

// Late DELETE replies must be inert across identity/lifetime and search ownership boundaries.
export const ObsoleteCancellationResults = {
  play: reportPlay(async ({ canvasElement, step }) => withClock(async clock => {
    for (const recovery of [true, false]) {
      for (const exit of ["sign-out", "unmount"]) {
        for (const outcome of ["filled", "released", "uncertain", "rejected"]) {
          await step(`${recovery ? "Lost POST recovery" : "Direct cancel"}: ${outcome} after ${exit}`, async () => withLobby(canvasElement, async view => {
            const pending = deferred();
            view.api.respond = async (_route, init, body) => {
              if (init.method === "DELETE") return pending.promise;
              if (recovery) throw new TypeError("lost POST response");
              return waitingSeat(body);
            };
            await view.click("Find online");
            if (!recovery) await view.click("Cancel search");
            const cancellation = view.actionResult;
            expect(view.requests.map(request => request.method)).toEqual(["POST", "DELETE"]);
            if (exit === "sign-out") {
              await view.click("Sign out");
              expect(view.lobby.activeActionId).toBeNull();
              expect(view.lobby.isBusy).toBe(false);
            } else await view.unmount();
            const storage = { ...localStorage };
            const error = view.lobby.error;
            await view.settle(() => outcome === "rejected" ? pending.reject(new TypeError("offline")) : pending.resolve(
              outcome === "filled" ? { status: "match_found", ...filledMatch } : outcome === "released" ? { status: "cancelled" } : {}
            ));
            if (!recovery) expect(await cancellation).toBe(false);
            expect({ ...localStorage }).toEqual(storage);
            expect(view.events).toEqual([]);
            expect(view.lobby.error).toBe(error);
            if (exit === "sign-out") {
              expect(view.lobby.searchState).toBeNull();
              expect(view.lobby.isSearchCancelPending).toBe(false);
              expect(view.lobby.activeActionId).toBeNull();
              expect(view.lobby.isBusy).toBe(false);
            }
            expect(clock.timeouts.size).toBe(0);
            expect(view.requests).toHaveLength(2);
          }));
        }
      }
    }
  })),
};

export const NewerSearchCancellationOwnership = {
  play: reportPlay(async ({ canvasElement, step }) => {
    for (const recovery of [false, true]) {
      for (const outcome of ["filled", "released", "uncertain", "rejected"]) {
        await step(`${recovery ? "Recovery" : "Direct cancel"} ${outcome} cannot overwrite a newer pending cancellation`, async () => withLobby(canvasElement, async view => {
          const old = deferred();
          const newer = deferred();
          let posts = 0;
          let deletes = 0;
          view.api.respond = async (_route, init, body) => {
            if (init.method === "DELETE") return ++deletes === 1 ? old.promise : newer.promise;
            posts += 1;
            if (recovery && posts === 1) throw new TypeError("lost POST");
            return { ...waitingSeat(body), matchID: posts === 1 ? "waiting-duel" : "newer-duel" };
          };
          await view.click("Find online");
          if (!recovery) await view.click("Cancel search");
          const oldCancellation = view.actionResult;
          await view.click("Find online");
          expect(view.lobby.searchState.matchID).toBe("newer-duel");
          expect(view.lobby.isSearchCancelPending).toBe(false);
          await view.click("Cancel search");
          const newCancellation = view.actionResult;
          expect(deletes).toBe(2);
          expect(view.requests[3].body).toEqual(view.requests[2].body);
          const storage = { ...localStorage };
          await view.settle(() => outcome === "rejected" ? old.reject(new TypeError("offline")) : old.resolve(
            outcome === "filled" ? { status: "match_found", ...filledMatch } : outcome === "released" ? { status: "cancelled" } : {}
          ));
          if (!recovery) expect(await oldCancellation).toBe(false);
          expect(view.lobby.searchState.matchID).toBe("newer-duel");
          expect(view.lobby.isSearchCancelPending).toBe(true);
          expect(view.lobby.error).toBe("");
          expect({ ...localStorage }).toEqual(storage);
          expect(view.events).toEqual([]);
          await view.settle(() => newer.resolve({}));
          expect(await newCancellation).toBe(false);
          expect(view.lobby.isSearchCancelPending).toBe(false);
          expect(view.lobby.searchState.phase).toBe("cancelUnconfirmed");
          view.api.respond = async () => ({ status: "cancelled" });
          await view.click("Cancel search");
          expect(await view.actionResult).toBe(true);
          expect(view.lobby.searchState).toBeNull();
          expect(readLastActiveMatch()).toBeNull();
          expect(view.requests[4].body).toEqual(view.requests[2].body);
        }));
      }
    }
  }),
};

export const ProductionLobby = {
  play: reportPlay(async ({ canvasElement }) => withLobby(canvasElement, async view => {
    const screen = within(canvasElement.ownerDocument.body);
    const online = await screen.findByRole("button", { name: /Ranked 1v1/ });
    const pending = deferred();
    let reply = pending.promise;
    view.api.respond = async (_route, init, body) => init.method === "DELETE" ? reply : waitingSeat(body);
    const click = button => act(async () => button.click());

    await click(online);
    expect(view.requests.at(-1)).toMatchObject({ route: "/api/matches/matchmake", method: "POST" });
    expect(online).toHaveTextContent("Ranked 1v1");
    expect(online).toHaveAttribute("aria-busy", "true");
    await click(await screen.findByRole("button", { name: "Cancel", exact: true }));
    expect(online).not.toHaveAttribute("aria-busy");
    // Hold DELETE open beyond the dialog's normal exit animation.
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByText("Cancelling search…")).toBeVisible(), { timeout: 2000 });
    expect(online).toBeDisabled();
    expect(screen.getByRole("button", { name: /Play a Friend/ })).toBeDisabled();
    expect(view.requests.map(request => request.method)).toEqual(["POST", "DELETE"]);
    await view.settle(() => pending.reject(new TypeError("lost reply")));
    const retry = await screen.findByRole("button", { name: "Retry cancellation" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(online).toBeDisabled();
    const retryReply = deferred();
    reply = retryReply.promise;
    await click(retry);
    expect(view.requests[2].body).toEqual(view.requests[1].body);
    await view.settle(() => retryReply.resolve({ status: "cancelled" }));
    await waitFor(() => expect(online).toBeEnabled());
    expect(readLastActiveMatch()).toBeNull();

    const filled = deferred();
    reply = filled.promise;
    await click(online);
    expect(view.requests.at(-1)).toMatchObject({ route: "/api/matches/matchmake", method: "POST" });
    await click(await screen.findByRole("button", { name: "Cancel", exact: true }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await view.settle(() => filled.resolve({ status: "match_found", ...filledMatch }));
    expect(view.router.push).toHaveBeenCalledWith("/g/filled-duel");
    expect(readLastActiveMatch()).toMatchObject({ matchID: "filled-duel", playerID: "1" });
  }, { home: true })),
};

const nativeBot = { key: "settlegraph-v2", displayName: "SettleGraph 009" };
const llmBot = { key: "llm:openai:gpt-6.2-sol", displayName: "Sol" };

export const SettleGraphBotStart = {
  play: reportPlay(async ({ canvasElement }) => withLobby(canvasElement, async view => {
    const screen = within(canvasElement.ownerDocument.body);
    view.api.respond = async () => ({ matchID: "native-bot-duel", playerID: "0", playerCredentials: "synthetic-bot-seat" });
    await act(async () => screen.getByRole("button", { name: /Play vs Bot/ }).click());

    expect(screen.queryByRole("dialog", { name: "Choose an opponent" })).not.toBeInTheDocument();
    expect(view.requests).toHaveLength(1);
    expect(view.requests[0]).toMatchObject({
      route: "/api/matches/create",
      method: "POST",
      body: { modeId: "duel", opponentType: "bot", botKey: nativeBot.key },
    });
    expect(view.events).toContainEqual(["navigate", "/g/native-bot-duel"]);
    expect(readLastActiveMatch(window.localStorage)).toMatchObject({ matchID: "native-bot-duel", playerID: "0" });
  }, { home: true, initialBotOpponents: [nativeBot] })),
};

export const PrivateBotOpponentPicker = {
  play: reportPlay(async ({ canvasElement }) => withLobby(canvasElement, async view => {
    const screen = within(canvasElement.ownerDocument.body);
    const match = deferred();
    view.api.respond = async () => match.promise;
    const playBot = screen.getByRole("button", { name: /Play vs Bot/ });

    await act(async () => playBot.click());
    let picker = within(await screen.findByRole("dialog", { name: "Choose an opponent" }));
    expect(picker.getByRole("button", { name: nativeBot.displayName })).toBeVisible();
    expect(picker.getByText(/the game makes one automatically/)).toBeVisible();
    expect(picker.getByRole("button", { name: llmBot.displayName })).toBeVisible();
    expect(view.requests).toHaveLength(0);

    await act(async () => picker.getByRole("button", { name: "Cancel" }).click());
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Choose an opponent" })).not.toBeInTheDocument());
    expect(view.requests).toHaveLength(0);

    await act(async () => playBot.click());
    picker = within(await screen.findByRole("dialog", { name: "Choose an opponent" }));
    await act(async () => picker.getByRole("button", { name: llmBot.displayName }).click());
    expect(await screen.findByRole("button", { name: /Starting/ })).toBeDisabled();
    expect(view.requests).toEqual([{
      route: "/api/matches/create",
      method: "POST",
      body: { modeId: "duel", opponentType: "bot", botKey: llmBot.key },
    }]);
    await view.settle(() => match.resolve({ matchID: "private-llm-duel", playerID: "0", playerCredentials: "human-seat" }));
    expect(view.events).toContainEqual(["navigate", "/g/private-llm-duel"]);
    expect(readLastActiveMatch(window.localStorage)).toMatchObject({ matchID: "private-llm-duel", playerID: "0" });
  }, { home: true, initialBotOpponents: [nativeBot, llmBot] })),
};

export const PrivateBotWithoutNativeBot = {
  play: reportPlay(async ({ canvasElement }) => withLobby(canvasElement, async view => {
    const screen = within(canvasElement.ownerDocument.body);
    const playBot = await screen.findByRole("button", { name: /Play vs Bot/ });
    await act(async () => playBot.click());
    const picker = within(await screen.findByRole("dialog", { name: "Choose an opponent" }));

    expect(picker.getByRole("button", { name: llmBot.displayName })).toBeVisible();
    expect(picker.queryByRole("button", { name: nativeBot.displayName })).not.toBeInTheDocument();
    expect(view.requests).toEqual([{ route: "/api/matches/bot-opponents", method: "GET", body: null }]);
  }, { home: true, initialAccount: null, restoredAccount: account, restoredBotOpponents: [llmBot] })),
};

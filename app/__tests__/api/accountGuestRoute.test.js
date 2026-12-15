import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createFakeAccountsPool } from "../../../lib/server/__tests__/helpers/fakeAccountsPool.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "..", "..", "..");
const guestRoutePath = path.join(repoRoot, "app", "api", "account", "guest", "handler.js");
const meRoutePath = path.join(repoRoot, "app", "api", "account", "me", "handler.js");
const logoutRoutePath = path.join(
  repoRoot,
  "app",
  "api",
  "account",
  "logout",
  "handler.js"
);

const loadRoute = async (routePath) => {
  expect(fs.existsSync(routePath)).toBe(true);
  return import(`${pathToFileURL(routePath).href}?t=${Date.now()}`);
};

const createAuth = (sessions) => ({
  api: {
    getSession: vi.fn(async () => {
      const next = Array.isArray(sessions) ? sessions.shift() : sessions;
      return next ?? null;
    }),
    signOut: vi.fn(async () => ({
      headers: new Headers({
        "set-cookie": "better-auth.session_token=; Max-Age=0; Path=/; HttpOnly",
      }),
      response: { success: true },
    })),
  },
});

const createSession = ({ userId = "user_1", isAnonymous = true, email } = {}) => ({
  user: {
    id: userId,
    isAnonymous,
    ...(email ? { email } : {}),
  },
  session: {
    id: `session_${userId}`,
    token: `token_${userId}`,
  },
});

afterEach(() => {
  vi.resetModules();
});

describe("account guest API route", () => {
  it("requires a Better Auth session before creating a profile", async () => {
    const { createAccountGuestRoute } = await loadRoute(guestRoutePath);
    const { pool } = createFakeAccountsPool();
    const POST = createAccountGuestRoute({ pool, auth: createAuth(null) });

    const response = await POST(
      new Request("http://localhost/api/account/guest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: "Ada",
          avatarEmoji: "🤠",
          avatarColor: "sky",
        }),
      })
    );
    const json = await response.json();

    expect(response.status).toBe(401);
    expect(json.error).toBe("Sign in or start a guest session first.");
  });

  it("creates a guest profile for the current Better Auth user", async () => {
    const { createAccountGuestRoute } = await loadRoute(guestRoutePath);
    const { pool } = createFakeAccountsPool();
    const POST = createAccountGuestRoute({
      pool,
      auth: createAuth(createSession({ userId: "user_ada" })),
    });

    const request = new Request("http://localhost/api/account/guest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "Ada",
        avatarEmoji: "🤠",
        avatarColor: "sky",
      }),
    });

    const response = await POST(request);
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.account.id).toBe("user_ada");
    expect(json.account.status).toBe("guest");
    expect(json.account.currentUsername).toMatch(/^Guest \d{4}$/);
    expect(json.account.avatarEmoji).toBe("😀");
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("gives a first-time signed-in player an editable, non-guest name", async () => {
    const { createAccountGuestRoute, createAccountProfileUpdateRoute } = await loadRoute(guestRoutePath);
    const { pool } = createFakeAccountsPool();
    const auth = createAuth(createSession({ isAnonymous: false }));
    const POST = createAccountGuestRoute({ pool, auth });
    const PATCH = createAccountProfileUpdateRoute({ pool, auth });
    const url = "http://localhost/api/account/guest";
    const { account } = await (await POST(new Request(url, { method: "POST" }))).json();
    expect(account.status).toBe("claimed");
    expect(account.currentUsername).toMatch(/^[A-Za-z0-9_]{1,16}$/);
    expect(account.avatarEmoji).toBe("😀");
    const response = await PATCH(new Request(url, {
      method: "PATCH",
      body: JSON.stringify({ username: "Guest 4821", avatarEmoji: "😀", avatarColor: "royal" }),
    }));
    expect(response.status).toBe(400);
  });

  it("generates the guest profile on the server and keeps it on repeated provisioning", async () => {
    const { createAccountGuestRoute } = await loadRoute(guestRoutePath);
    const { pool, state } = createFakeAccountsPool();
    const POST = createAccountGuestRoute({
      pool,
      auth: createAuth(createSession()),
      generateUsername: () => "Guest 4821",
    });
    const provision = (username) => POST(new Request("http://localhost/api/account/guest", {
      method: "POST",
      body: JSON.stringify({ username, avatarEmoji: "🤠", avatarColor: "sky" }),
    }));

    const first = await (await provision("Custom")).json();
    const second = await (await provision("Different")).json();

    expect(first.account).toMatchObject({
      id: "user_1", currentUsername: "Guest 4821", status: "guest",
    });
    expect(second.account).toMatchObject({ id: first.account.id, currentUsername: first.account.currentUsername, avatarEmoji: first.account.avatarEmoji, avatarColor: first.account.avatarColor });
    expect(state.accounts[0].avatarEmoji).toBe("😀");
    expect(state.accounts).toHaveLength(1);
    expect(state.usernameHistory).toHaveLength(1);
  });

  it("displays the smiley for existing numbered guests without rewriting the saved profile", async () => {
    const { createAccountMeRoute } = await loadRoute(meRoutePath);
    const { pool, state } = createFakeAccountsPool();
    state.accounts.push({
      id: "user_1", status: "guest", currentUsername: "Guest 5806", avatarEmoji: "👤", avatarColor: "royal",
    });
    const GET = createAccountMeRoute({ pool, auth: createAuth(createSession()) });
    const response = await GET(new Request("http://localhost/api/account/me"));
    expect((await response.json()).account).toMatchObject({ currentUsername: "Guest 5806", avatarEmoji: "😀" });
    expect(state.accounts[0].avatarEmoji).toBe("👤");
  });

  it.each([true, false])("requires signup to edit a profile (anonymous: %s)", async (isAnonymous) => {
    const { createAccountGuestRoute, createAccountProfileUpdateRoute } = await loadRoute(guestRoutePath);
    const { pool, state } = createFakeAccountsPool();
    const auth = createAuth(createSession({ isAnonymous }));
    const POST = createAccountGuestRoute({ pool, auth, generateUsername: () => "QuietOre9B" });
    const PATCH = createAccountProfileUpdateRoute({ pool, auth });
    await POST(new Request("http://localhost/api/account/guest", { method: "POST" }));

    const response = await PATCH(new Request("http://localhost/api/account/guest", {
      method: "PATCH",
      body: JSON.stringify({ username: "Ada_Lovelace", avatarEmoji: "🧠", avatarColor: "violet" }),
    }));

    expect(response.status).toBe(isAnonymous ? 403 : 200);
    expect(state.accounts[0].currentUsername).toBe(isAnonymous ? "QuietOre9B" : "Ada_Lovelace");
    expect(state.usernameHistory).toHaveLength(isAnonymous ? 1 : 2);
  });

  it("saves a 16-character username and rejects a 17-character rename", async () => {
    const { createAccountGuestRoute, createAccountProfileUpdateRoute } = await loadRoute(guestRoutePath);
    const { pool, state } = createFakeAccountsPool();
    const auth = createAuth(createSession({ isAnonymous: false }));
    const POST = createAccountGuestRoute({ pool, auth, generateUsername: () => "QuietOre9B" });
    const PATCH = createAccountProfileUpdateRoute({ pool, auth });
    await POST(new Request("http://localhost/api/account/guest", { method: "POST" }));

    const rename = (username) => PATCH(new Request("http://localhost/api/account/guest", {
      method: "PATCH",
      body: JSON.stringify({ username, avatarEmoji: "🧠", avatarColor: "violet" }),
    }));

    const accepted = await rename("HarbourMaster_92");
    expect(accepted.status).toBe(200);
    expect((await accepted.json()).account.currentUsername).toBe("HarbourMaster_92");

    const rejected = await rename("HarbourMaster_923");
    expect(rejected.status).toBe(400);
    expect(state.accounts[0].currentUsername).toBe("HarbourMaster_92");
    expect(state.usernameHistory).toHaveLength(2);
  });

  it("gives a signed-in owner their sign-in email and a guest none", async () => {
    const { createAccountGuestRoute } = await loadRoute(guestRoutePath);
    const { createAccountMeRoute } = await loadRoute(meRoutePath);
    const { pool } = createFakeAccountsPool();
    const claimed = createSession({ userId: "user_bo", isAnonymous: false, email: "bo@example.test" });
    const guest = createSession({ userId: "user_cy", email: "temp-cy@anonymous.invalid" });
    const auth = createAuth([claimed, claimed, guest, guest]);
    let usernameIndex = 0;
    const POST = createAccountGuestRoute({ pool, auth, generateUsername: () => ["QuietOre9B", "AmberPort7A"][usernameIndex++] });
    const GET = createAccountMeRoute({ pool, auth });
    const upsert = (username) =>
      POST(
        new Request("http://localhost/api/account/guest", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username, avatarEmoji: "😀", avatarColor: "sky" }),
        })
      );

    await upsert("Bo");
    const claimedMe = await (await GET(new Request("http://localhost/api/account/me"))).json();
    await upsert("Cy");
    const guestMe = await (await GET(new Request("http://localhost/api/account/me"))).json();

    expect(claimedMe.account.currentUsername).toBe("QuietOre9B");
    expect(claimedMe.email).toBe("bo@example.test");
    expect(guestMe.account.currentUsername).toBe("AmberPort7A");
    expect(guestMe.email).toBeNull();
  });

  it("reports the email for a fresh authenticated login before profile provisioning", async () => {
    const { createAccountMeRoute } = await loadRoute(meRoutePath);
    const { pool } = createFakeAccountsPool();
    const auth = createAuth(createSession({ isAnonymous: false, email: "new@example.test" }));
    const response = await createAccountMeRoute({ pool, auth })(new Request("http://localhost/api/account/me"));
    expect(await response.json()).toEqual({ account: null, email: "new@example.test" });
  });

  it("reports a failed sign-out so the player can retry", async () => {
    const { createAccountLogoutRoute } = await loadRoute(logoutRoutePath);
    const auth = createAuth(createSession());
    auth.api.signOut.mockRejectedValue(new Error("Session store offline"));
    const response = await createAccountLogoutRoute({ authImpl: auth })(new Request("http://localhost/api/account/logout", { method: "POST" }));
    expect(response.ok).toBe(false);
    expect(await response.json()).toHaveProperty("error");
  });

  it("clears the guest session cookie on logout", async () => {
    const { createAccountLogoutRoute } = await loadRoute(logoutRoutePath);
    const auth = createAuth(createSession());
    const POST = createAccountLogoutRoute({ authImpl: auth });

    const response = await POST(
      new Request("http://localhost/api/account/logout", {
        method: "POST",
        headers: {
          cookie: "settlehex_session=selector.token",
        },
      })
    );
    const json = await response.json();
    const setCookie = response.headers.get("set-cookie");

    expect(response.status).toBe(200);
    expect(json).toEqual({ ok: true });
    expect(auth.api.signOut).toHaveBeenCalledWith({
      headers: expect.any(Headers),
      returnHeaders: true,
    });
    expect(setCookie).toContain("better-auth.session_token=");
    expect(setCookie).toContain("settlehex_session=");
    expect(setCookie).toContain("Max-Age=0");
    expect(setCookie).toContain("HttpOnly");
  });
});

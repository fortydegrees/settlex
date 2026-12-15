import { afterAll, describe, expect, it, vi } from "vitest";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { createEmailSignIn } from "../auth/emailSignIn.js";
import { auth as productionAuth, getSocialProviders } from "../auth/betterAuth.js";
import { resetPoolForTests } from "../db/getPool.js";
import { guestClaimConflicts, transferAccountProfile } from "../accounts/transferAccountProfile.js";

// Isolate app-owned profile persistence while exercising the real production
// auth options, anonymous linking hook, cookie signing and session endpoints.
vi.mock("../accounts/transferAccountProfile.js", () => ({
  guestClaimConflicts: vi.fn().mockResolvedValue(false),
  transferAccountProfile: vi.fn().mockResolvedValue(undefined),
}));

afterAll(resetPoolForTests);
const origin = "http://localhost:3000";
const cookieHeader = (response) => response.headers.getSetCookie()
  .map((cookie) => cookie.split(";")[0]).join("; ");
const createIsolatedAuth = (options = {}) => {
  const database = { auth_users: [], auth_sessions: [], auth_accounts: [], auth_verifications: [] };
  const auth = betterAuth({ ...productionAuth.options, ...options, database: memoryAdapter(database) });
  const request = (path, { body, cookie = "" } = {}) => auth.handler(new Request(`${origin}/api/auth/${path}`, {
    method: body ? "POST" : "GET",
    headers: { origin, "Content-Type": "application/json", cookie },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }));
  return { database, request };
};

// Exercise the real callbacks and signed sessions with simulated provider
// responses and a local inbox.
const createLinkingFixture = ({ reserve = async () => true, deliver } = {}) => {
  let message;
  const { database, request } = createIsolatedAuth({
    socialProviders: getSocialProviders({
      GOOGLE_CLIENT_ID: "test-google", GOOGLE_CLIENT_SECRET: "test-google-secret",
      DISCORD_CLIENT_ID: "test-discord", DISCORD_CLIENT_SECRET: "test-discord-secret",
    }),
    plugins: [...productionAuth.options.plugins.filter(({ id }) => id !== "email-otp"), createEmailSignIn({
      secret: productionAuth.options.secret,
      reserve,
      deliver: deliver ?? (async (data) => { message = data; }),
    })],
    logger: { disabled: true },
  });
  const sessionUser = async (response) => {
    const session = await request("get-session", { cookie: cookieHeader(response) });
    return (await session.json())?.user;
  };
  const byEmail = async (email) => {
    message = null;
    await request("email-otp/send-verification-otp", { body: { email, type: "sign-in" } });
    expect(message?.email).toBe(email.toLowerCase());
    const result = await request("sign-in/email-otp", { body: { email, otp: message.otp } });
    expect(result.status).toBe(200);
    return sessionUser(result);
  };
  const byProvider = async (provider, profile, expectedError = null, cookie = "") => {
    const start = await request("sign-in/social", {
      cookie,
      body: { provider, callbackURL: origin, disableRedirect: true },
    });
    const redirect = new URL((await start.json()).url);
    expect(redirect.searchParams.get("redirect_uri")).toBe(`${origin}/api/auth/callback/${provider}`);
    expect(redirect.searchParams.get("scope").split(" ").sort()).toEqual(
      provider === "google" ? ["email", "openid", "profile"] : ["email", "identify"]
    );
    const state = redirect.searchParams.get("state");
    expect(state).toBeTruthy();
    const exchange = vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      const endpoint = new URL(url instanceof Request ? url.url : url);
      switch (endpoint.origin + decodeURIComponent(endpoint.pathname)) {
        case "https://oauth2.googleapis.com/token": {
          const claims = { sub: "google-player", name: "Fixture", ...profile };
          const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
          return Response.json({ access_token: "fixture", id_token: `fixture.${payload}.fixture` });
        }
        case "https://discord.com/api/oauth2/token":
          return Response.json({ access_token: "fixture" });
        case "https://discord.com/api/users/@me":
          return Response.json({ id: "100000000000000000", username: "Fixture", avatar: null, ...profile });
        default:
          throw new Error(`Unexpected provider request to ${endpoint.pathname}`);
      }
    });
    try {
      const callback = await request(`callback/${provider}?code=test&state=${encodeURIComponent(state)}`, {
        cookie: [cookie, cookieHeader(start)].filter(Boolean).join("; "),
      });
      expect(callback.status).toBe(302);
      const error = new URL(callback.headers.get("location")).searchParams.get("error");
      expect(error).toBe(expectedError);
      return await sessionUser(callback);
    } finally {
      exchange.mockRestore();
    }
  };
  return { byEmail, byProvider, request, sessionUser, database, inbox: () => message };
};

describe("passwordless email sign-in", () => {
  const email = "player@example.org";
  const send = (request, address = email) => request("email-otp/send-verification-otp", {
    body: { email: address, type: "sign-in" },
  });
  const verify = (request, otp) => request("sign-in/email-otp", { body: { email, otp } });

  const linkToken = (message) => new URLSearchParams(new URL(message.loginUrl).hash.slice(1)).get("login");
  const follow = (request, token, cookie = "", confirmLink = false) => request("sign-in/email-otp", {
    cookie, body: { email: "", otp: "", linkToken: token, confirmLink },
  });

  it("returns to the Google profile with either the emailed code or link", async () => {
    const { request, byProvider, inbox, sessionUser, database } = createLinkingFixture();
    const address = "returning@gmail.com";
    const original = await byProvider("google", { email: address, email_verified: true });
    const issued = await send(request, address);
    const message = inbox();
    const result = await request("sign-in/email-otp", {
      body: { email: address, otp: message.otp, prepareProfile: true },
    });
    expect((await sessionUser(result)).id).toBe(original.id);
    expect((await follow(request, linkToken(message), cookieHeader(issued))).ok).toBe(false);
    const next = await send(request, address);
    const linked = await follow(request, linkToken(inbox()), cookieHeader(next));
    expect((await sessionUser(linked)).id).toBe(original.id);
    expect(database.auth_users).toHaveLength(1);
  });

  it("accepts a one-click link in the requesting browser and spends the accompanying code", async () => {
    const { request, byEmail, inbox, sessionUser } = createLinkingFixture();
    const original = await byEmail(email);
    const sent = await send(request);
    const message = inbox();
    expect(new URL(message.loginUrl).origin).toBe(origin);
    expect(new URL(message.loginUrl).search).toBe("");
    expect(message.loginUrl).not.toContain(email);
    const token = linkToken(message);
    const cookie = cookieHeader(sent);
    expect(cookie).not.toContain(token);
    const result = await follow(request, token, cookie);
    expect(result.status).toBe(200);
    expect((await sessionUser(result)).id).toBe(original.id);
    expect((await verify(request, message.otp)).ok).toBe(false);
    expect((await follow(request, token, cookie)).ok).toBe(false);
  });

  it("keeps a link preview from spending the code and asks for confirmation in a different browser", async () => {
    const { request, inbox, database } = createLinkingFixture();
    await send(request);
    const token = linkToken(inbox());
    const preview = await follow(request, token);
    expect(await preview.json()).toEqual({ confirmEmail: email });
    expect(cookieHeader(preview)).not.toContain("session_token");
    const result = await follow(request, token, "", true);
    const setup = await result.json();
    expect(setup.email).toBe(email);
    expect(setup.profileToken).toHaveLength(43);
    expect(database.auth_users).toHaveLength(0);
    expect((await follow(request, token, "", true)).ok).toBe(false);
    expect((await verify(request, setup.profileToken)).ok).toBe(true);
  });

  it("rejects tampered and superseded links without exhausting attempts on a fresh code", async () => {
    const { request, inbox, database } = createLinkingFixture();
    await send(request);
    const old = linkToken(inbox());
    database.auth_verifications[0].createdAt = new Date(0);
    await send(request);
    const token = linkToken(inbox());
    const changed = (token[0] === "a" ? "b" : "a") + token.slice(1);
    for (const bad of [old, old, old, changed]) {
      expect((await follow(request, bad, "", true)).status).toBe(400);
    }
    expect((await verify(request, inbox().otp)).status).toBe(200);
    expect((await follow(request, token, "", true)).ok).toBe(false);
  });

  it("defers a new profile until Done and never asks returning players to set up again", async () => {
    const { request, inbox, database } = createLinkingFixture();
    const prepare = (otp) => request("sign-in/email-otp", { body: { email, otp, prepareProfile: true } });
    await send(request);
    const { otp } = inbox();
    const response = await prepare(otp);
    expect(response.status).toBe(200);
    const { profileToken } = await response.json();
    expect(profileToken).toMatch(/^[\w-]{43}$/);
    expect(cookieHeader(response)).not.toContain("session_token");
    expect(database.auth_users).toHaveLength(0);
    expect(database.auth_verifications[0].value).not.toContain(profileToken);
    expect((await prepare(otp)).ok).toBe(false);
    const registered = await verify(request, profileToken);
    expect(registered.status).toBe(200);
    expect((await registered.json()).newPlayer).toBe(true);
    expect((await verify(request, profileToken)).ok).toBe(false);
    await send(request);
    const returning = await prepare(inbox().otp);
    expect(returning.status).toBe(200);
    expect((await returning.json()).newPlayer).toBeUndefined();
    expect(cookieHeader(returning)).toContain("session_token");
    expect(database.auth_users).toHaveLength(1);
  });

  it("keeps a blocked resend from invalidating the first code, then consumes it once", async () => {
    const reserve = vi.fn().mockResolvedValueOnce(true).mockResolvedValue(false);
    const { request, inbox, database } = createLinkingFixture({ reserve });
    expect((await send(request)).status).toBe(200);
    const { otp } = inbox();
    expect(otp).toMatch(/^\d{6}$/);
    expect(database.auth_verifications[0].value).not.toMatch(/^\d{6}:/);
    expect((await send(request, email.toUpperCase())).status).toBe(429);
    expect(reserve.mock.calls[0][0]).toEqual(reserve.mock.calls[1][0]);
    expect((await verify(request, otp)).status).toBe(200);
    expect((await verify(request, otp)).ok).toBe(false);
    expect(database.auth_sessions).toHaveLength(1);
  });

  it("rejects expired codes and codes with three wrong attempts", async () => {
    const { request, inbox, database } = createLinkingFixture();
    await send(request);
    database.auth_verifications[0].expiresAt = new Date(0);
    expect((await verify(request, inbox().otp)).ok).toBe(false);
    await send(request);
    const { otp } = inbox();
    const wrong = otp === "000000" ? "111111" : "000000";
    for (let i = 0; i < 3; i++) expect((await verify(request, wrong)).ok).toBe(false);
    expect((await verify(request, otp)).ok).toBe(false);
    expect(database.auth_sessions).toHaveLength(0);
  });

  it("expires an abandoned setup and never issues a session for its proof", async () => {
    const { request, inbox, database } = createLinkingFixture();
    await send(request);
    const response = await request("sign-in/email-otp", {
      body: { email, otp: inbox().otp, prepareProfile: true },
    });
    const { profileToken } = await response.json();
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(profileToken).toHaveLength(43);
    database.auth_verifications[0].expiresAt = new Date(0);
    expect((await verify(request, profileToken)).ok).toBe(false);
    expect(database.auth_users).toHaveLength(0);
    expect(database.auth_sessions).toHaveLength(0);
  });

  it("limits the mail service to public sign-in addresses and hides delivery failures", async () => {
    const deliver = vi.fn().mockRejectedValue(new Error("sensitive provider payload"));
    const { request, database } = createLinkingFixture({ deliver });
    expect((await send(request, "guest@settlehex.local")).status).toBe(400);
    expect((await request("email-otp/send-verification-otp", { body: { email, type: "forget-password" } })).status).toBe(400);
    expect((await request("email-otp/request-password-reset", { body: { email } })).status).toBe(404);
    expect(deliver).not.toHaveBeenCalled();
    const failed = await send(request);
    expect(failed.status).toBe(503);
    expect(await failed.text()).not.toContain("sensitive provider payload");
    expect(database.auth_users).toHaveLength(0);
  });
});

describe("sign-in methods for the same SettleHex player", () => {
  const email = "player@gmail.com";
  const google = { email, email_verified: true };
  const discord = { email, verified: true };

  it.each([["google", google], ["discord", discord]])("returns from a guest to an existing player with %s", async (provider, profile) => {
    const { byEmail, byProvider, request, sessionUser } = createLinkingFixture();
    const player = await byEmail(email);
    const guest = await request("sign-in/anonymous", { body: {} });
    const anonymous = await sessionUser(guest);
    guestClaimConflicts.mockResolvedValue(true);
    try {
      const result = await byProvider(provider, profile, null, cookieHeader(guest));
      expect(result.id).toBe(player.id);
      expect((await sessionUser(guest)).id).toBe(anonymous.id);
    } finally {
      guestClaimConflicts.mockResolvedValue(false);
    }
  });

  it.each([["google", google], ["discord", discord]])("returns the same user by email after %s", async (provider, profile) => {
    const { byProvider, byEmail, database } = createLinkingFixture();
    const first = await byProvider(provider, profile);
    expect((await byEmail(email)).id).toBe(first.id);
    expect(database.auth_users).toHaveLength(1);
    expect((await byProvider(provider, profile)).id).toBe(first.id);
    expect(database.auth_accounts).toHaveLength(1);
    const [link] = database.auth_accounts;
    expect(link.providerId).toBe(provider);
    expect(link.accessToken ?? null).toBeNull();
    expect(link.refreshToken ?? null).toBeNull();
    expect(link.idToken ?? null).toBeNull();
  });

  it("keeps a returning profile when Google registers the address during email setup", async () => {
    const { byProvider, inbox, request, database } = createLinkingFixture();
    await request("email-otp/send-verification-otp", { body: { email, type: "sign-in" } });
    const prepared = await request("sign-in/email-otp", {
      body: { email, otp: inbox().otp, prepareProfile: true },
    });
    const { profileToken } = await prepared.json();
    const player = await byProvider("google", google);
    const result = await request("sign-in/email-otp", { body: { email, otp: profileToken } });
    const returned = await result.json();
    expect(returned.user.id).toBe(player.id);
    expect(returned.newPlayer).toBeUndefined();
    expect(database.auth_users).toHaveLength(1);
  });

  it("automatically links both verified providers after email, keeping other inboxes separate", async () => {
    const { byEmail, byProvider, database } = createLinkingFixture();
    const first = await byEmail(email);
    expect((await byProvider("google", { ...google, email: email.toUpperCase() })).id).toBe(first.id);
    expect((await byProvider("discord", discord)).id).toBe(first.id);
    expect(database.auth_users).toHaveLength(1);
    const work = { sub: "work", email: "player@example.org", hd: "example.org", email_verified: true };
    expect((await byProvider("google", work)).id).not.toBe(first.id);
    expect(database.auth_users).toHaveLength(2);
  });

  it.each([
    ["discord", { email, verified: false }],
    ["discord", { email }],
    ["google", { email, email_verified: false }],
    ["google", { email: "player@example.org", email_verified: true }],
  ])("blocks %s from registering or linking an unproven inbox %j", async (provider, profile) => {
    const { byProvider, byEmail, database } = createLinkingFixture();
    expect(await byProvider(provider, profile, "email_not_found")).toBeUndefined();
    expect(database.auth_users).toHaveLength(0);
    await byEmail(profile.email);
    expect(await byProvider(provider, profile, "email_not_found")).toBeUndefined();
    expect(database.auth_accounts).toHaveLength(0);
  });

  it("requires proof of a legacy password account's inbox before allowing a new provider", async () => {
    const { byProvider, byEmail, request, sessionUser, database } = createLinkingFixture();
    const signup = await request("sign-up/email", {
      body: { name: "Fixture", email, password: "synthetic-fixture-password" },
    });
    const original = await sessionUser(signup);
    expect(await byProvider("google", google, "account_not_linked")).toBeUndefined();
    expect((await byEmail(email)).id).toBe(original.id);
    expect(await sessionUser(signup)).toBeUndefined();
    expect(database.auth_accounts.some(({ providerId }) => providerId === "credential")).toBe(false);
    expect((await byProvider("google", google)).id).toBe(original.id);
    expect(database.auth_users).toHaveLength(1);
  });
});

describe("production Better Auth configuration with isolated persistence", () => {
  it("uses the configured public application origin for provider callbacks", async () => {
    vi.stubEnv("BETTER_AUTH_URL", "");
    vi.stubEnv("PUBLIC_APP_URL", "https://game.example.test");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
    vi.stubEnv("NEXTAUTH_URL", "");
    try {
      const { getAuthBaseUrl } = await import("../auth/betterAuth.js");
      expect(getAuthBaseUrl()).toBe("https://game.example.test");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("keeps email verification enabled for both social providers during account linking", async () => {
    const context = await productionAuth.$context;
    expect(context.trustedProviders).not.toContain("google");
    expect(context.trustedProviders).not.toContain("discord");
    expect(productionAuth.options.account.accountLinking.enabled).toBe(true);
  });

  it("creates anonymous sessions in the configured models and resolves their signed cookies", async () => {
    const { database, request } = createIsolatedAuth();
    const guest = await request("sign-in/anonymous", { body: {} });
    expect(guest.status).toBe(200);
    const created = await guest.json();
    expect(created.user.isAnonymous).toBe(true);
    expect(created.user.email).toMatch(/@settlehex\.local$/);
    const cookie = cookieHeader(guest);
    expect(cookie).toContain("better-auth.session_token=");
    const session = await (await request("get-session", { cookie })).json();
    expect(session.user.id).toBe(created.user.id);
    expect(database.auth_users).toHaveLength(1);
    expect(database.auth_sessions).toHaveLength(1);
    expect(await (await request("get-session")).json()).toBeNull();
  });

  it("links a guest profile to email signup, rejects wrong passwords, and revokes sessions on logout", async () => {
    const { request } = createIsolatedAuth();
    const guest = await request("sign-in/anonymous", { body: {} });
    const anonymousId = (await guest.json()).user.id;
    const signup = await request("sign-up/email", {
      cookie: cookieHeader(guest),
      body: { name: "Upgrade Fixture", email: "upgrade-fixture@example.invalid", password: "synthetic-upgrade-password-2026" },
    });
    expect(signup.status).toBe(200);
    const user = (await signup.json()).user;
    expect(user.id).not.toBe(anonymousId);
    expect(user.isAnonymous).toBe(false);
    expect(transferAccountProfile).toHaveBeenCalledWith({ fromAccountId: anonymousId, toAccountId: user.id });
    const wrong = await request("sign-in/email", { body: { email: user.email, password: "incorrect-synthetic-password" } });
    expect(wrong.status).toBe(401);
    const login = await request("sign-in/email", { body: { email: user.email, password: "synthetic-upgrade-password-2026" } });
    expect(login.status).toBe(200);
    const cookie = cookieHeader(login);
    expect((await (await request("get-session", { cookie })).json()).user.id).toBe(user.id);
    expect((await request("sign-out", { cookie, body: {} })).status).toBe(200);
    expect(await (await request("get-session", { cookie })).json()).toBeNull();
  });
});

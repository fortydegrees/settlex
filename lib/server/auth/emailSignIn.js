import { createHmac, randomBytes } from "node:crypto";
import { APIError, createAuthEndpoint, createAuthMiddleware } from "better-auth/api";
import { constantTimeEqual, symmetricDecrypt, symmetricEncrypt } from "better-auth/crypto";
import { emailOTP } from "better-auth/plugins/email-otp";
import { CODE_LIFETIME_MINUTES } from "./loginEmail.js";

const digest = (secret, purpose, value) =>
  createHmac("sha256", secret).update(purpose).update("\0").update(value).digest("hex");

const invalidLink = () => APIError.from("BAD_REQUEST", {
  code: "INVALID_LOGIN_LINK", message: "Request a new login email.",
});

// The link is a sealed copy of the same challenge. Only Better Auth's
// sign-in endpoint consumes it, so using either option retires both.
function emailLinks(secret) {
  const key = digest(secret, "login-link", "v1");
  const cookie = "settlehex.login-request";
  const ttl = CODE_LIFETIME_MINUTES * 60;
  const browserProof = (token) => digest(secret, "login-browser", token);
  return {
    async issue(ctx, email, otp) {
      const token = await symmetricEncrypt({
        key, data: JSON.stringify({ email, otp, expires: Date.now() + ttl * 1000 }),
      });
      // Fragments stay out of server logs, referrers and preview GETs.
      const url = new URL("/", ctx.context.baseURL);
      url.hash = "login=" + token;
      ctx.setCookie(cookie, browserProof(token), {
        httpOnly: true, sameSite: "lax", secure: url.protocol === "https:",
        maxAge: ttl, path: "/api/auth/sign-in/email-otp",
      });
      return url.href;
    },
    redeem: createAuthMiddleware(async (ctx) => {
      const token = ctx.body.linkToken;
      if (typeof token !== "string" || !/^[a-f0-9]{100,2048}$/.test(token)) throw invalidLink();
      let payload;
      try {
        payload = JSON.parse(await symmetricDecrypt({ key, data: token }));
      } catch {
        throw invalidLink();
      }
      const { email, otp, expires } = payload;
      if (expires <= Date.now()) throw invalidLink();
      // A stale link must not cost an attempt on a newer code. Better
      // Auth stores our hash followed by a colon and the attempt count.
      const active = await ctx.context.internalAdapter.findVerificationValue("sign-in-otp-" + email);
      if (!active || active.expiresAt <= new Date() ||
          !constantTimeEqual(active.value.split(":")[0], digest(secret, "sign-in-code", otp))) {
        throw invalidLink();
      }
      // Only the browser that requested this email can log in on open.
      // A different browser (including an email scanner) needs a click.
      if (ctx.body.confirmLink !== true && ctx.getCookie(cookie) !== browserProof(token)) {
        return Response.json({ confirmEmail: email }, { headers: { "Cache-Control": "no-store" } });
      }
      return { context: { body: { email, otp, prepareProfile: true } } };
    }),
  };
}

// Budget one reservation per message, even if the provider times out. Other
// mail sent by the Oracle tenancy is outside this application-level limit.
async function reserveMonthlySend(pool) {
  const { rowCount } = await pool.query(`
    INSERT INTO sign_in_email_months AS months (month_start, requests)
      VALUES (DATE_TRUNC('month', NOW() AT TIME ZONE 'UTC')::date, 1)
    ON CONFLICT (month_start) DO UPDATE SET requests = months.requests + 1
    WHERE months.requests < 3000
    RETURNING 1
  `);
  return rowCount === 1;
}

// Reserve before issuing a code. A rejected resend must not replace the code
// in the player's inbox. The single upsert serializes simultaneous requests
// for the same inbox, even from different browsers or web processes.
export async function reserveEmailCode(pool, recipientKey) {
  const { rowCount } = await pool.query(`
    WITH expired AS (
      DELETE FROM sign_in_email_limits
      WHERE last_request < NOW() - INTERVAL '1 day' AND recipient_key <> $1
    )
    INSERT INTO sign_in_email_limits AS limits (recipient_key, last_request, window_start, requests)
    VALUES ($1, NOW(), NOW(), 1)
    ON CONFLICT (recipient_key) DO UPDATE SET
      last_request = NOW(),
      window_start = CASE WHEN limits.window_start <= NOW() - INTERVAL '1 hour'
                          THEN NOW() ELSE limits.window_start END,
      requests = CASE WHEN limits.window_start <= NOW() - INTERVAL '1 hour'
                      THEN 1 ELSE limits.requests + 1 END
    WHERE limits.last_request <= NOW() - INTERVAL '30 seconds'
      AND (limits.requests < 6 OR limits.window_start <= NOW() - INTERVAL '1 hour')
    RETURNING 1
  `, [recipientKey]);
  return rowCount === 1 && reserveMonthlySend(pool);
}

export function createEmailSignIn({ secret, reserve, deliver }) {
  const links = emailLinks(secret);
  const options = {
    otpLength: 6,
    expiresIn: CODE_LIFETIME_MINUTES * 60,
    allowedAttempts: 3,
    storeOTP: { hash: async (otp) => digest(secret, "sign-in-code", otp) },
    sendVerificationOTP: deliver,
  };
  const plugin = emailOTP(options);
  const setup = emailOTP({ ...options, generateOTP: () => randomBytes(32).toString("base64url") });
  const { sendVerificationOTP, createVerificationOTP, signInEmailOTP } = plugin.endpoints;

  // Better Auth's default dispatch logs delivery failures and returns success.
  // Keep its route, middleware and code generator, but await provider acceptance
  // before telling the player to check their inbox.
  const send = createAuthEndpoint(sendVerificationOTP.path, sendVerificationOTP.options, async (ctx) => {
    const email = ctx.body.email.toLowerCase();
    if (ctx.body.type !== "sign-in" || email.length > 254 ||
        !/^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$/.test(email) || email.endsWith(".local")) {
      throw APIError.from("BAD_REQUEST", { code: "INVALID_EMAIL", message: "Enter a valid email." });
    }
    if (!await reserve(digest(secret, "sign-in-inbox", email))) {
      throw APIError.from("TOO_MANY_REQUESTS", {
        code: "EMAIL_CODE_LIMIT",
        message: "Please wait before requesting another code.",
      });
    }
    const otp = await createVerificationOTP({ body: ctx.body, context: ctx.context });
    try {
      await deliver({ email, otp, loginUrl: await links.issue(ctx, email, otp) });
    } catch {
      // Provider errors can include the recipient and message body.
      throw APIError.from("SERVICE_UNAVAILABLE", {
        code: "EMAIL_SEND_FAILED",
        message: "Couldn’t send your code. Try again shortly.",
      });
    }
    return ctx.json({ success: true });
  });
  // Better Auth only reaches user creation AFTER consuming a valid code
  // and finding no user. Pause before claiming guest games until Done.
  // If another method registers the address meanwhile, the UI must not
  // apply a draft username or avatar to that existing player.
  const newPlayers = new WeakSet();
  const beforeCreate = async (_, ctx) => {
    if (ctx?.path !== signInEmailOTP.path) return;
    if (ctx.body.prepareProfile === true && /^\d{6}$/.test(ctx.body.otp)) {
      throw APIError.from("CONFLICT", { code: "PROFILE_REQUIRED", message: "Choose your profile." });
    }
    if (ctx.request) newPlayers.add(ctx.request);
  };

  const finish = createAuthMiddleware(async (ctx) => {
    if (newPlayers.has(ctx.request) && ctx.context.returned?.user) {
      return ctx.json({ ...ctx.context.returned, newPlayer: true });
    }
    if (ctx.context.returned?.body?.code !== "PROFILE_REQUIRED") return;
    // Exchange the consumed code for a single-use, hashed continuation.
    // The same expiry, verifier and atomic consumption apply on Done.
    const profileToken = await setup.endpoints.createVerificationOTP({
      body: { email: ctx.body.email, type: "sign-in" }, context: ctx.context,
    });
    return Response.json({ profileToken, email: ctx.body.email }, { headers: { "Cache-Control": "no-store" } });
  });

  // Only sign-in routes belong here. Keep password resets, email changes and
  // code-generation helpers off the public router.
  return {
    ...plugin,
    endpoints: { sendVerificationOTP: send, signInEmailOTP },
    init() {
      const databaseHooks = { user: { create: { before: beforeCreate } } };
      return { options: { databaseHooks } };
    },
    hooks: {
      before: [{ matcher: (ctx) => ctx.path === signInEmailOTP.path && ctx.body?.linkToken !== undefined, handler: links.redeem }],
      after: [{ matcher: (ctx) => ctx.path === signInEmailOTP.path, handler: finish }],
    },
  };
}

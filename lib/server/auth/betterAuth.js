import environment from "../../config/environment.cjs";
const { readEnvironment } = environment;
import { betterAuth } from "better-auth";
import { APIError, getSessionFromCtx } from "better-auth/api";
import { anonymous } from "better-auth/plugins/anonymous";
import { getPool } from "../db/getPool.js";
import { generateGuestUsername } from "../accounts/generateGuestUsername.js";
import { guestClaimConflicts, transferAccountProfile } from "../accounts/transferAccountProfile.js";
import { createEmailSignIn, reserveEmailCode } from "./emailSignIn.js";
import { createSignInMailer, getEmailCompartment } from "./oracleSignInMail.js";

const DEVELOPMENT_AUTH_SECRET =
  "development-only-settlehex-better-auth-secret-change-before-production";
const BUILD_TIME_AUTH_SECRET =
  "build-time-only-settlehex-better-auth-secret";
export const EMAIL_PASSWORD_AUTH_ENABLED = true;

export const allowsBuildTimeServerPlaceholders = () =>
  readEnvironment(process.env, "SETTLEHEX_ALLOW_BUILD_TIME_SERVER_PLACEHOLDERS") === "1";

export const getAuthSecret = () => {
  const secret = process.env.BETTER_AUTH_SECRET?.trim();
  if (secret) return secret;

  if (allowsBuildTimeServerPlaceholders()) {
    return BUILD_TIME_AUTH_SECRET;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("BETTER_AUTH_SECRET is required in production");
  }

  return DEVELOPMENT_AUTH_SECRET;
};

export const getAuthBaseUrl = () => {
  const configured =
    process.env.BETTER_AUTH_URL?.trim() ||
    process.env.PUBLIC_APP_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.NEXTAUTH_URL?.trim();

  if (configured) return configured;
  return process.env.NODE_ENV === "production" ? undefined : "http://localhost:3000";
};

const providerConfig = ({ clientId, clientSecret, provesEmail }) => {
  if (!clientId?.trim() || !clientSecret?.trim()) return null;
  return {
    clientId: clientId.trim(),
    clientSecret: clientSecret.trim(),
    // Better Auth checks verification on implicit links, but can otherwise
    // register a new social login against an unverified inbox. Withhold that
    // address so both paths stop before creating a user or provider link.
    mapProfileToUser: (profile) => provesEmail(profile)
      ? { emailVerified: true }
      : { email: undefined, emailVerified: false },
  };
};

export const getSocialProviders = (env = process.env) => {
  const google = providerConfig({
    clientId: env.GOOGLE_CLIENT_ID,
    clientSecret: env.GOOGLE_CLIENT_SECRET,
    // For third-party mailboxes Google's verification can be historical.
    // https://developers.google.com/identity/sign-in/web/backend-auth
    provesEmail: ({ email, email_verified, hd }) => email_verified === true &&
      (/@gmail\.com$/i.test(email) || (typeof hd === "string" && hd.trim().length > 0)),
  });
  const discord = providerConfig({
    clientId: env.DISCORD_CLIENT_ID,
    clientSecret: env.DISCORD_CLIENT_SECRET,
    provesEmail: ({ verified }) => verified === true,
  });

  return {
    ...(google ? { google } : {}),
    ...(discord ? { discord } : {}),
  };
};

const emailCompartment = getEmailCompartment();
export const EMAIL_OTP_AUTH_ENABLED = Boolean(emailCompartment);
const pool = getPool();
const secret = getAuthSecret();
const localMailbox = process.env.NODE_ENV === "development" &&
  /^http:\/\/127\.0\.0\.1:\d+$/.test(getAuthBaseUrl()) &&
  process.env.SETTLEHEX_DEV_MAIL_SOCKET;

export const auth = betterAuth({
  appName: "SettleHex",
  baseURL: getAuthBaseUrl(),
  ...(localMailbox ? { advanced: { cookiePrefix: "settlehex-review" } } : {}),
  secret,
  database: pool,
  emailAndPassword: {
    enabled: EMAIL_PASSWORD_AUTH_ENABLED,
  },
  user: {
    modelName: "auth_users",
  },
  session: {
    modelName: "auth_sessions",
  },
  account: {
    modelName: "auth_accounts",
    updateAccountOnSignIn: false,
    accountLinking: {
      enabled: true,
      requireLocalEmailVerified: true,
    },
  },
  verification: {
    modelName: "auth_verifications",
  },
  databaseHooks: {
    // Sign-in needs the provider's stable subject, never access to the
    // player's Google or Discord account after the callback.
    account: {
      create: {
        before: async (account) => {
          if (!["google", "discord"].includes(account.providerId)) return;
          return { data: {
            accessToken: null, refreshToken: null, idToken: null,
            accessTokenExpiresAt: null, refreshTokenExpiresAt: null,
          } };
        },
      },
    },
    session: {
      create: {
        before: async ({ userId }, ctx) => {
          if (!ctx?.headers) return;
          // A verified login can return to an existing player. The transfer
          // below only claims a guest if the destination has no profile.
          // Preserve the original conflict check for password-based upgrades.
          if (ctx.path === "/sign-in/email-otp" || ctx.path === "/callback/:id") return;
          const previous = await getSessionFromCtx(ctx, { disableRefresh: true });
          if (!previous?.user.isAnonymous || previous.user.id === userId) return;
          const conflicts = await guestClaimConflicts({ fromAccountId: previous.user.id, toAccountId: userId });
          // A guest upgrading in this browser keeps their session if the
          // credential already belongs to a different SettleHex profile.
          if (conflicts) {
            throw APIError.from("CONFLICT", {
              code: "GUEST_PROFILE_CONFLICT",
              message: "This sign-in already belongs to another SettleHex profile. Use a different sign-in to keep your guest games.",
            });
          }
        },
      },
    },
  },
  socialProviders: getSocialProviders(),
  plugins: [
    ...(emailCompartment ? [createEmailSignIn({
      secret,
      reserve: (key) => reserveEmailCode(pool, key),
      deliver: localMailbox
        ? async (message) => (await import("./developmentMailbox.js")).deliver(localMailbox, message)
        : createSignInMailer(emailCompartment),
    })] : []),
    anonymous({
      emailDomainName: "settlehex.local",
      generateName: () => generateGuestUsername(),
      // A returning provider login may already own a separate SettleHex
      // profile. Keep the guest and its history if the transfer can't happen.
      disableDeleteAnonymousUser: true,
      onLinkAccount: async ({ anonymousUser, newUser, ctx }) => {
        if (newUser.user.isAnonymous) return;
        const transferred = await transferAccountProfile({
          fromAccountId: anonymousUser.user.id,
          toAccountId: newUser.user.id,
        });
        if (!transferred) return;
        try {
          await ctx.context.internalAdapter.deleteUser(anonymousUser.user.id);
        } catch (error) {
          ctx.context.logger.error("Failed to clean up the claimed guest login", { error });
        }
      },
    }),
  ],
});

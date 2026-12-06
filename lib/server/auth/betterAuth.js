import environment from "../../config/environment.cjs";
const { readEnvironment } = environment;
import { betterAuth } from "better-auth";
import { APIError, getSessionFromCtx } from "better-auth/api";
import { anonymous } from "better-auth/plugins/anonymous";
import { getPool } from "../db/getPool.js";
import { generateGuestUsername } from "../accounts/generateGuestUsername.js";
import { guestClaimConflicts, transferAccountProfile } from "../accounts/transferAccountProfile.js";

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

const providerConfig = ({ clientId, clientSecret }) => {
  if (!clientId?.trim() || !clientSecret?.trim()) return null;
  return {
    clientId: clientId.trim(),
    clientSecret: clientSecret.trim(),
  };
};

export const getSocialProviders = () => {
  const google = providerConfig({
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  });
  const discord = providerConfig({
    clientId: process.env.DISCORD_CLIENT_ID,
    clientSecret: process.env.DISCORD_CLIENT_SECRET,
  });

  return {
    ...(google ? { google } : {}),
    ...(discord ? { discord } : {}),
  };
};

export const auth = betterAuth({
  appName: "Settlehex",
  baseURL: getAuthBaseUrl(),
  secret: getAuthSecret(),
  database: getPool(),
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
    accountLinking: {
      enabled: true,
    },
  },
  verification: {
    modelName: "auth_verifications",
  },
  databaseHooks: {
    session: {
      create: {
        before: async ({ userId }, ctx) => {
          if (!ctx?.headers) return;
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

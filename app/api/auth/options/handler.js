import { NextResponse } from "next/server";
import {
  EMAIL_PASSWORD_AUTH_ENABLED,
  EMAIL_OTP_AUTH_ENABLED,
  getSocialProviders,
} from "../../../../lib/server/auth/betterAuth.js";

const getConfiguredSocialProviderIds = (providers) =>
  Object.keys(providers ?? {}).sort();

export const createAuthOptionsRoute =
  ({
    emailPassword = EMAIL_PASSWORD_AUTH_ENABLED,
    emailOtp = EMAIL_OTP_AUTH_ENABLED,
    getSocialProviders: getSocialProvidersImpl = getSocialProviders,
  } = {}) =>
  async () =>
    NextResponse.json({
      emailPassword: Boolean(emailPassword),
      emailOtp: Boolean(emailOtp),
      socialProviders: getConfiguredSocialProviderIds(getSocialProvidersImpl()),
    });

export const GET = createAuthOptionsRoute();

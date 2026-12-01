const GUEST_SESSION_COOKIE_NAME = "settlehex_session";

const shouldUseSecureCookies = () =>
  process.env.PUBLIC_APP_URL?.startsWith("https://") ?? false;

export {
  GUEST_SESSION_COOKIE_NAME,
  shouldUseSecureCookies,
};

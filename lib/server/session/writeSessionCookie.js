import {
  GUEST_SESSION_COOKIE_NAME,
  shouldUseSecureCookies,
} from "./cookieNames.js";

const serializeCookie = ({ name, value, maxAge, secure }) => {
  const parts = [
    `${name}=${value}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
  ];

  if (secure) {
    parts.push("Secure");
  }

  return parts.join("; ");
};

export const clearSessionCookie = (response) => {
  response.headers.append(
    "Set-Cookie",
    serializeCookie({
      name: GUEST_SESSION_COOKIE_NAME,
      value: "",
      maxAge: 0,
      secure: shouldUseSecureCookies(),
    })
  );

  return response;
};

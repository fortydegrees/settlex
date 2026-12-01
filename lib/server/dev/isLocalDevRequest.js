export function isLocalDevRequest(request, url = new URL(request.url)) {
  const origin = request.headers.get("origin");
  return ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) &&
    (!origin || origin === url.origin) && request.headers.get("sec-fetch-site") !== "cross-site";
}

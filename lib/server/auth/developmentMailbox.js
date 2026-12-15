import { request } from "node:http";

// An opt-in Unix socket lets a local review use an isolated mail transport.
// Never put codes in a URL, the dev server log or a browser response.
export function deliver(socketPath, message) {
  if (process.env.NODE_ENV !== "development") throw new Error("Development only");
  return new Promise((resolve, reject) => {
    const req = request({ socketPath, method: "POST", path: "/", signal: AbortSignal.timeout(30000) }, (res) => {
      res.resume();
      if (res.statusCode === 204) resolve();
      else reject(new Error("Mail was not accepted"));
    });
    req.on("error", reject);
    req.end(JSON.stringify(message));
  });
}

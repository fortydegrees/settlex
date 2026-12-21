import { createECDH } from "node:crypto";

// Subscriptions and deliveries must use the same identity. Derive it from
// the signing key so a stale VAPID_PUBLIC_KEY cannot reach the browser.
function getSigningPublicKey(privateKey) {
  const bytes = Buffer.from(privateKey, "base64url");
  if (bytes.length !== 32 || bytes.toString("base64url") !== privateKey) return "";

  const key = createECDH("prime256v1");
  try {
    key.setPrivateKey(bytes);
  } catch {
    return "";
  }
  return key.getPublicKey().toString("base64url");
}

export function getWebPushConfig({ env = process.env } = {}) {
  const privateKey = env.VAPID_PRIVATE_KEY?.trim() ?? "";
  const subject = env.VAPID_SUBJECT?.trim() ?? "";
  const publicKey = getSigningPublicKey(privateKey);
  return {
    configured: Boolean(publicKey && subject),
    publicKey,
    privateKey,
    subject,
  };
}

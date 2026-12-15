export const CODE_LIFETIME_MINUTES = 5;

// Let the mail client handle typography and dark mode. Keep the long
// login URL behind a text link when the client supports HTML.
export function loginMessage(otp, loginUrl) {
  const url = new URL(loginUrl);
  if (!/^\d{6}$/.test(otp) || !/^#login=[a-f0-9]+$/.test(url.hash) ||
      (url.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(url.hostname))) {
    throw new Error("Invalid login email");
  }
  const href = url.origin + "/" + url.hash;
  const expiry = `The code and link expire in ${CODE_LIFETIME_MINUTES} minutes.`;
  const footer = "If you didn’t request this email, you can ignore it.";
  return {
    subject: "Your SettleHex login code",
    bodyText: [
      `Your SettleHex login code is ${otp}.`,
      `Or log in directly\n${href}`,
      expiry,
      footer,
    ].join("\n\n"),
    bodyHtml: `<!doctype html><html lang="en"><body>
      <p>Enter <strong>${otp}</strong> in SettleHex or <a href="${href}">log in directly</a>.</p>
      <p>${expiry}</p>
      <p>${footer}</p>
    </body></html>`,
  };
}

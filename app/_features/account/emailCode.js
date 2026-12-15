import { authClient } from "../../../lib/client/authClient";

export async function sendCode(email) {
  const { data, error } = await authClient.emailOtp.sendVerificationOtp({ email, type: "sign-in" });
  if (data?.success) return;
  if (error?.status === 429) throw new Error("Please wait before requesting another code.");
  if (error?.code === "INVALID_EMAIL") throw new Error("Enter a valid email.");
  throw new Error("Couldn't send your code. Try again shortly.");
}

export async function signInWithCode({ email, otp, prepareProfile = true, linkToken, confirmLink }) {
  const body = linkToken
    ? { email: "", otp: "", linkToken, confirmLink }
    : { email, otp, prepareProfile };
  const { data, error } = await authClient.signIn.emailOtp(body);
  if (data?.profileToken || data?.user?.id || data?.confirmEmail) return data;
  if (error?.status === 429) throw new Error("Too many attempts. Try again in a minute.");
  if (linkToken) throw new Error("This link no longer works. Request a new email.");
  if (!prepareProfile || error?.code === "OTP_EXPIRED" || error?.code === "TOO_MANY_ATTEMPTS") {
    throw new Error("Request a new code to continue.");
  }
  if (error?.code === "INVALID_OTP") throw new Error("Try the code from the latest email.");
  throw new Error("Couldn't check your code. Try again.");
}

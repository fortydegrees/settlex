import { afterEach, expect, it, vi } from "vitest";
import { authClient } from "../../../../lib/client/authClient";
import { sendCode, signInWithCode } from "../emailCode";

vi.mock("../../../../lib/client/authClient", () => ({
  authClient: { emailOtp: { sendVerificationOtp: vi.fn() }, signIn: { emailOtp: vi.fn() } },
}));
afterEach(() => vi.resetAllMocks());

const email = "new@example.invalid";
it("only requests sign-in codes and hides delivery errors", async () => {
  const send = authClient.emailOtp.sendVerificationOtp;
  send.mockResolvedValueOnce({ error: { status: 503, message: "mail provider details" } });
  await expect(sendCode(email)).rejects.toThrow("Couldn't send your code. Try again shortly.");
  expect(send).toHaveBeenCalledWith({ email, type: "sign-in" });
});

it("asks for setup before an email claim and redeems its proof only on confirmation", async () => {
  const verify = authClient.signIn.emailOtp;
  verify.mockResolvedValueOnce({ data: { profileToken: "proof" } })
    .mockResolvedValueOnce({ data: { user: { id: "new" }, newPlayer: true } });
  const pending = await signInWithCode({ email, otp: "000011" });
  expect(verify).toHaveBeenCalledWith({ email, otp: "000011", prepareProfile: true });
  const player = await signInWithCode({ email, otp: pending.profileToken, prepareProfile: false });
  expect(verify).toHaveBeenLastCalledWith({ email, otp: "proof", prepareProfile: false });
  expect(player).toMatchObject({ user: { id: "new" }, newPlayer: true });
});

it("distinguishes retries from an expired code or setup", async () => {
  const verify = authClient.signIn.emailOtp;
  verify.mockResolvedValue({ error: { code: "INVALID_OTP" } });
  await expect(signInWithCode({ email, otp: "123456" })).rejects.toThrow("latest email");
  await expect(signInWithCode({ email, otp: "expired", prepareProfile: false })).rejects.toThrow("Request a new code");
  verify.mockResolvedValue({ error: { code: "OTP_EXPIRED" } });
  await expect(signInWithCode({ email, otp: "123456" })).rejects.toThrow("Request a new code");
});

it("confirms an email link only on request and offers recovery for a spent link", async () => {
  const verify = authClient.signIn.emailOtp;
  verify.mockResolvedValueOnce({ data: { confirmEmail: email } })
    .mockResolvedValueOnce({ data: { user: { id: "saved" } } })
    .mockResolvedValueOnce({ error: { code: "INVALID_LOGIN_LINK" } });
  const linkToken = "test-link";
  expect(await signInWithCode({ linkToken, confirmLink: false })).toEqual({ confirmEmail: email });
  expect(verify).toHaveBeenCalledWith({ email: "", otp: "", linkToken, confirmLink: false });
  const confirmed = await signInWithCode({ linkToken, confirmLink: true });
  expect(confirmed.user.id).toBe("saved");
  expect(verify).toHaveBeenLastCalledWith({ email: "", otp: "", linkToken, confirmLink: true });
  await expect(signInWithCode({ linkToken })).rejects.toThrow("Request a new email");
});

import { generateKeyPairSync } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FetchHttpClient, InstancePrincipalsAuthenticationDetailsProviderBuilder } from "oci-common";
import { createSignInMailer, getEmailCompartment } from "../auth/oracleSignInMail.js";

const compartmentId = "ocid1.compartment.oc1..fixture";
const email = "player@example.invalid";
const otp = "030411";
const loginUrl = "https://settlehex.com/#login=abcde123";
const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

// Keep the SDK's real regional endpoint, serialization and response handling.
// Replace instance metadata and HTTP so no credentials or network are needed.
function fixture() {
  const build = vi.spyOn(InstancePrincipalsAuthenticationDetailsProviderBuilder.prototype, "build")
    .mockResolvedValue({ getPassphrase: () => null, getPrivateKey: () => privateKey });
  const send = vi.spyOn(FetchHttpClient.prototype, "send").mockImplementation(async () =>
    Response.json({ messageId: "mail", envelopeId: "envelope", suppressedRecipients: [] }));
  return { build, send, deliver: createSignInMailer(compartmentId) };
}

afterEach(() => vi.restoreAllMocks());

describe("Oracle sign-in email", () => {
  it("requires an explicit mail compartment", () => {
    expect(getEmailCompartment({})).toBeNull();
    expect(getEmailCompartment({ SETTLEHEX_OCI_EMAIL_COMPARTMENT_ID: compartmentId })).toBe(compartmentId);
    expect(() => getEmailCompartment({ SETTLEHEX_OCI_EMAIL_COMPARTMENT_ID: "unrelated" })).toThrow();
  });

  it("uses the London sending endpoint, only the approved identity and one recipient", async () => {
    const { send, build, deliver } = fixture();
    expect(build).not.toHaveBeenCalled();
    await deliver({ email, otp, loginUrl });
    const [request] = send.mock.calls[0];
    expect(String(request.uri)).toBe("https://cell0.submit.email.uk-london-1.oci.oraclecloud.com/20220926/actions/submitEmail");
    const message = JSON.parse(request.body);
    expect(message.sender).toEqual({
      compartmentId, senderAddress: { name: "SettleHex", email: "login@mail.settlehex.com" },
    });
    expect(message.recipients).toEqual({ to: [{ email }] });
    expect(message.subject).not.toContain(otp);
    expect(message.subject).not.toContain(loginUrl);
    expect(message.subject).not.toMatch(/\d/);
    expect(message.bodyText).toContain(otp);
    expect(message.bodyText).toContain(loginUrl);
    expect(message.bodyHtml).toContain(`href="${loginUrl}"`);
    expect(message.bodyHtml).toContain(otp);
    expect(message.bodyText).toContain("5 minutes");
    await deliver({ email, otp: "012345", loginUrl: "https://settlehex.com/#login=ff984" });
    const next = JSON.parse(send.mock.calls[1][0].body);
    expect(next.subject).toBe(message.subject);
    expect(next.bodyText).toContain("012345");
    expect(next.bodyHtml).toContain("012345");
    expect(build).toHaveBeenCalledTimes(1);
  });

  it("recovers from unavailable metadata and rejects suppressed mail without retrying", async () => {
    const { send, build, deliver } = fixture();
    build.mockRejectedValueOnce(new Error("no identity"));
    await expect(deliver({ email, otp, loginUrl })).rejects.toThrow("no identity");
    send.mockResolvedValueOnce(Response.json({ messageId: "mail", suppressedRecipients: [{ email }] }));
    await expect(deliver({ email, otp, loginUrl })).rejects.toThrow("not accepted");
    send.mockResolvedValueOnce(Response.json({ code: "Unavailable", message: "busy" }, { status: 503 }));
    await expect(deliver({ email, otp, loginUrl })).rejects.toThrow();
    expect(send).toHaveBeenCalledTimes(2);
  });
});

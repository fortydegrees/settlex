import environment from "../../config/environment.cjs";
import { loginMessage } from "./loginEmail.js";

export function getEmailCompartment(env = process.env) {
  const id = environment.readEnvironment(env, "SETTLEHEX_OCI_EMAIL_COMPARTMENT_ID")?.trim();
  if (!id) return null;
  if (!/^ocid1\.compartment\.oc1\.\.[a-z0-9]+$/.test(id)) {
    throw new Error("Invalid SETTLEHEX_OCI_EMAIL_COMPARTMENT_ID");
  }
  return id;
}

// Only the configured web process needs the SDK or access to instance metadata.
// The instance principal refreshes its own credentials. No SMTP password needed.
async function connect() {
  const [common, { EmailDPClient }] = await Promise.all([
    import("oci-common"),
    import("oci-emaildataplane"),
  ]);
  const authenticationDetailsProvider =
    await new common.InstancePrincipalsAuthenticationDetailsProviderBuilder().build();
  const client = new EmailDPClient({ authenticationDetailsProvider }, {
    // Retrying a submission after a lost response could send two messages.
    retryConfiguration: common.NoRetryConfigurationDetails,
    // The SDK copies these fetch options for each submission. Each call
    // needs its own abort signal, even though we reuse the same client.
    httpOptions: { get signal() { return AbortSignal.timeout(10000); } },
  });
  client.regionId = "uk-london-1";
  return client;
}

export function createSignInMailer(compartmentId) {
  let connection;
  return async ({ email, otp, loginUrl }) => {
    const message = loginMessage(otp, loginUrl);
    connection ??= connect().catch((error) => {
      connection = undefined;
      throw error;
    });
    const client = await connection;
    const { emailSubmittedResponse } = await client.submitEmail({
      submitEmailDetails: {
        sender: {
          compartmentId,
          senderAddress: { name: "SettleHex", email: "login@mail.settlehex.com" },
        },
        recipients: { to: [{ email }] },
        ...message,
      },
    });
    if (!emailSubmittedResponse?.messageId || emailSubmittedResponse.suppressedRecipients?.length) {
      throw new Error("Sign-in mail was not accepted");
    }
  };
}

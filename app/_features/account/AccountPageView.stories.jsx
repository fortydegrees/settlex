import { expect, fn, userEvent, waitFor, within } from "@storybook/test";
import { AccountPageView } from "./AccountPageView";
import { SampleAccount } from "../dev/page-kit/PageKitSamples.jsx";
import { guestIdentity } from "../dev/storybook/accountFixtures";

// The /account page in each account state. The header carries the sample
// account control; the real page wires both to one useSiteAccount state.

const callbacks = {
  onEditProfile: fn(),
  onSignOut: fn(),
  onEmailSignIn: fn(),
  onEmailSignUp: fn(),
  onSignInProvider: fn(),
  onUseExistingAccount: fn(),
};

const authOptions = {
  emailPassword: true,
  socialProviders: ["google", "discord"],
};

const guestAccount = {
  status: "guest",
  currentUsername: guestIdentity.name,
  avatarEmoji: guestIdentity.emoji,
  avatarColor: guestIdentity.color,
};

const claimedAccount = {
  status: "claimed",
  currentUsername: "HarbourFox",
  avatarEmoji: "🦊",
  avatarColor: "orange",
};

const meta = {
  title: "Composed Surfaces/Account & Identity/Account Page",
  component: AccountPageView,
  parameters: { layout: "fullscreen" },
  args: {
    ready: true,
    account: null,
    email: null,
    authOptions,
    accountControl: <SampleAccount signedIn={false} />,
    ...callbacks,
  },
  argTypes: {
    account: { control: false },
    authOptions: { control: false },
    accountControl: { control: false },
  },
};

export default meta;

export const SignedOut = {};

export const Loading = { args: { ready: false } };

export const Guest = { args: { account: guestAccount, accountControl: <SampleAccount /> } };

export const SignedIn = {
  args: { account: claimedAccount, email: "harbour.fox@example.com", accountControl: <SampleAccount /> },
};

export const LongUsername = {
  args: {
    account: { ...claimedAccount, currentUsername: "TheLongestHarbourTraderName2" },
    email: "a.very.long.address.for.a.harbour.trader@example.com",
  },
};

export const GuestSignup = {
  args: { account: guestAccount },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Sign up" })).toBeVisible()
    );
  },
};

export const MissingCredentials = {
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    const signInButtons = await screen.findAllByRole("button", { name: "Sign in" });
    await userEvent.click(signInButtons.at(-1));
    await waitFor(() =>
      expect(screen.getByText("Enter your email and a password.")).toBeVisible()
    );
  },
};

export const SignedInPhone = {
  args: SignedIn.args,
  parameters: { viewport: { defaultViewport: "settlehexMobile" } },
};

export const GuestPhone = {
  args: Guest.args,
  parameters: { viewport: { defaultViewport: "settlehexMobile" } },
};

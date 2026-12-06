import { expect, fn, userEvent, waitFor, within } from "@storybook/test";
import { IdentityModal } from "./IdentityModal";

// "Edit profile" from the account menu, for guests and signed-in players.

const existing = {
  initialName: "BoldTraderYM",
  initialEmoji: "😉",
  initialColor: "teal",
  onSubmit: fn(),
  onClose: fn(),
};

const meta = {
  title: "Product Patterns/Account & Identity/Edit Profile",
  component: IdentityModal,
  parameters: { layout: "fullscreen" },
  args: existing,
};

export default meta;

export const ExistingProfile = {};

export const PickEmojiAndColour = {
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await userEvent.click(await screen.findByRole("button", { name: "Emoji 🤠" }));
    await userEvent.click(screen.getByRole("button", { name: /Choose .*orange.* player color/i }));
    expect(screen.getByRole("button", { name: "Emoji 🤠" })).toHaveAttribute("aria-pressed", "true");
  },
};

export const EmptyName = {
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await userEvent.clear(await screen.findByLabelText("Username"));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.getByText("Enter a username.")).toBeVisible());
  },
};

export const InvalidName = {
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    const field = await screen.findByLabelText("Username");
    await userEvent.type(field, "!");
    await waitFor(() =>
      expect(screen.getByText("Use only letters, numbers and underscores.")).toBeVisible()
    );
  },
};

export const NameTaken = {
  args: {
    onSubmit: fn(async () => {
      throw new Error("That username is taken. Try another.");
    }),
  },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await userEvent.click(await screen.findByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("That username is taken."));
  },
};

export const Saving = {
  args: { onSubmit: fn(() => new Promise(() => {})) },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await userEvent.click(await screen.findByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled());
  },
};

export const LongUsername = {
  args: { initialName: "TheLongestHarbourTraderName2" },
};

export const Mobile = {
  parameters: { viewport: { defaultViewport: "settlehexMobile" } },
};

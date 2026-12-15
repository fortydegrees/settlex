import { expect, fn, userEvent, waitFor, within } from "@storybook/test";
import { IdentityModal } from "./IdentityModal";

// The profile step after signup and the full editor in account settings.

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

export const BrowseEmoji = {
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await userEvent.click(await screen.findByRole("button", { name: "All emoji" }));
    const category = await screen.findByRole("combobox", { name: "Emoji category" });
    await userEvent.selectOptions(category, "Animals & Nature");
    expect(await screen.findByRole("button", { name: "Emoji fox" })).toBeVisible();
  },
};

export const SearchAndSaveEmoji = {
  args: { onSubmit: fn() },
  play: async ({ canvasElement, args }) => {
    const screen = within(canvasElement.ownerDocument.body);
    const name = await screen.findByRole("textbox", { name: /Username/ });
    await userEvent.clear(name);
    await userEvent.type(name, "SpaceFox");
    await userEvent.click(screen.getByRole("button", { name: "All emoji" }));
    await userEvent.type(await screen.findByRole("searchbox"), "astronaut");
    await userEvent.click(screen.getByRole("button", { name: "Emoji woman astronaut: medium skin tone" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "All emoji" })).toHaveFocus());
    expect(args.onSubmit).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(args.onSubmit).toHaveBeenCalledWith({ name: "SpaceFox", emoji: "👩🏽‍🚀", color: "teal" });
  },
};

export const NewProfile = {
  args: { setup: true, initialEmoji: "👤", onSubmit: fn() },
  parameters: { viewport: { defaultViewport: "settlehexMobile" } },
  play: async ({ canvasElement, args }) => {
    const screen = within(canvasElement.ownerDocument.body);
    const field = await screen.findByRole("textbox", { name: /Username/ });
    expect(field).toHaveValue("");
    expect(screen.queryByText("Colour")).not.toBeInTheDocument();
    await userEvent.clear(field);
    await userEvent.type(field, "HarbourFox");
    await userEvent.click(screen.getByRole("button", { name: "Emoji 🤠" }));
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(args.onSubmit).toHaveBeenCalledWith({ name: "HarbourFox", emoji: "🤠", color: "teal" });
  },
};

export const RankedSignup = {
  args: {
    setup: true,
    ranked: true,
    initialEmoji: "😀",
    onSubmit: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const screen = within(canvasElement.ownerDocument.body);
    args.onSubmit.mockRejectedValueOnce(new Error("That username is already taken"));
    const save = await screen.findByRole("button", { name: "Save and play" });
    await userEvent.type(screen.getByRole("textbox", { name: /Username/ }), "TakenName");
    await userEvent.click(screen.getByRole("button", { name: "Emoji 😎" }));
    await userEvent.click(save);
    expect(await screen.findByRole("alert")).toHaveTextContent("already taken");
    const field = screen.getByRole("textbox", { name: /Username/ });
    await userEvent.clear(field);
    await userEvent.type(field, "PineFox");
    await userEvent.click(save);
    expect(args.onSubmit).toHaveBeenLastCalledWith({ name: "PineFox", emoji: "😎", color: "teal" });
  },
};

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
  args: { initialName: "HarbourMaster_92" },
};

export const Mobile = {
  parameters: { viewport: { defaultViewport: "settlehexMobile" } },
};

export const NewEmailProfile = {
  args: { setup: true, onUseAnotherEmail: fn(), onSubmit: fn() },
  play: async ({ canvasElement, args }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await userEvent.click(await screen.findByRole("button", { name: "Use another email" }));
    expect(args.onUseAnotherEmail).toHaveBeenCalledOnce();
    expect(args.onSubmit).not.toHaveBeenCalled();
  },
};

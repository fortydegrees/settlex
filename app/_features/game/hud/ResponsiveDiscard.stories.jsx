import { Client } from "boardgame.io/react";
import { expect, userEvent, waitFor, within } from "@storybook/test";
import { createSandboxGame } from "../../dev/sandbox/createSandboxGame";
import { cloneSandboxPreset } from "../../dev/sandbox/presets";
import { SandboxBoardShell } from "../../dev/sandbox/SandboxBoardShell";
import { MatchAlertContext } from "../../matches/alerts/MatchAlertProvider";

const preset = cloneSandboxPreset("discard");
const Match = Client({
  game: createSandboxGame(preset), numPlayers: preset.numPlayers, board: SandboxBoardShell, debug: false,
});

const meta = {
  title: "Composed Surfaces/Gameplay/Responsive Discard",
  parameters: { layout: "fullscreen" },
  render: () => (
    <MatchAlertContext.Provider value={{}}>
      <Match playerID={preset.defaultViewerSeat} isViewportWall />
    </MatchAlertContext.Provider>
  ),
};
export default meta;

export const ResizeDuringSelection = {
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    const win = canvasElement.ownerDocument.defaultView;
    const width = Object.getOwnPropertyDescriptor(win, "innerWidth");
    const resize = (value) => {
      Object.defineProperty(win, "innerWidth", { configurable: true, value });
      win.dispatchEvent(new Event("resize"));
    };
    try {
      resize(390);
      await screen.findByRole("button", { name: "Open game log" });
      await expect(screen.getByText("Discarding 5", { exact: true })).toBeVisible();
      await userEvent.click(await screen.findByRole("button", { name: "Discard ore, 2 available" }));
      resize(1280);
      await expect(await screen.findByRole("button", { name: "Put back ore" })).toBeEnabled();
      await userEvent.click(screen.getByRole("button", { name: "Discard brick, 1 available" }));
      resize(390);
      await userEvent.click(await screen.findByRole("button", { name: "Put back ore" }));
      for (const resource of ["Wood", "Sheep", "Wheat", "Ore"]) {
        await userEvent.click(screen.getByRole("button", { name: new RegExp(`^Discard ${resource},`, "i") }));
      }
      await userEvent.click(await screen.findByRole("button", { name: "Confirm discard" }));
      await waitFor(() => expect(screen.queryByRole("group", { name: "Discard 5 cards" })).not.toBeInTheDocument(), { timeout: 3000 });
      await expect(screen.getByText("Discarding 5", { exact: true })).toBeVisible();
    } finally {
      if (width) Object.defineProperty(win, "innerWidth", width);
      else delete win.innerWidth;
      win.dispatchEvent(new Event("resize"));
    }
  },
};

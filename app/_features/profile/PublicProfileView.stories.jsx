import { expect, within } from "@storybook/test";
import { PublicProfileView } from "./PublicProfileView";
import { FIXTURE_NOW, fixtureAccount, fixtureGames, fixtureProfile, newPlayerProfile } from "./fixtures/profileFixtures";

const meta = {
  title: "Composed Surfaces/Account & Identity/Public Profile",
  component: PublicProfileView,
  parameters: { layout: "fullscreen" },
  args: { profile: fixtureProfile, isOwnProfile: false, now: FIXTURE_NOW },
  argTypes: { profile: { control: false }, ratingSlot: { control: false }, now: { control: false } },
};

export default meta;

export const SomeoneElse = {
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement);
    const rows = screen.getAllByRole("link", { name: /^Replay:/ });
    expect(rows).toHaveLength(5);
    expect(rows[0]).toHaveAttribute("href", "/g/settlehex-fixture-0");
    expect(screen.queryByRole("link", { name: "Account settings" })).toBeNull();
  },
};

export const YourOwn = { args: { isOwnProfile: true } };

export const NewPlayerOwn = { args: { profile: newPlayerProfile, isOwnProfile: true } };

export const NewPlayerSomeoneElse = { args: { profile: newPlayerProfile } };

export const LongHistoryLabels = {
  args: {
    profile: {
      ...fixtureProfile,
      account: { ...fixtureAccount, currentUsername: "TheLongestHarbourTraderName28" },
      recentGames: fixtureGames.slice(0, 5).map((game) => ({
        ...game,
        opponent: { ...game.opponent, name: "AnOpponentWithAVeryLongNameIndeed" },
      })),
    },
  },
};

export const Mobile = {
  parameters: { viewport: { defaultViewport: "settlehexMobile" } },
};

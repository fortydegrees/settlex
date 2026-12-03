import { GameHistoryView } from "./GameHistoryView";
import { FIXTURE_NOW, emptySummary, fixtureAccount, fixtureHistory, fixtureSummary } from "./fixtures/profileFixtures";

const meta = {
  title: "Composed Surfaces/Account & Identity/Game History",
  component: GameHistoryView,
  parameters: { layout: "fullscreen" },
  args: { history: fixtureHistory, isOwnProfile: false, now: FIXTURE_NOW },
  argTypes: { history: { control: false }, now: { control: false } },
};

export default meta;

// The first 20 of 37 games, with Load more (it calls the games API, which
// Storybook does not serve, so it shows the retry state).
export const FirstPage = {};

export const FilteredToBotsAllShown = {
  args: {
    history: {
      ...fixtureHistory,
      opponents: "bots",
      total: 2,
      pageCount: 1,
      games: fixtureHistory.games.filter((game) => game.opponent.kind === "bot"),
    },
  },
};

export const NoGamesAgainstBots = {
  args: { history: { ...fixtureHistory, opponents: "bots", total: 0, pageCount: 1, games: [], summary: { ...fixtureSummary, bots: { games: 0, wins: 0 } } } },
};

export const NewPlayerOwn = {
  args: {
    isOwnProfile: true,
    history: { ...fixtureHistory, account: { ...fixtureAccount, currentUsername: "Saguaro" }, summary: emptySummary, total: 0, pageCount: 1, games: [] },
  },
};

export const Mobile = { parameters: { viewport: { defaultViewport: "settlehexMobile" } } };

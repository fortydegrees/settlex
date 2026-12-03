import { createElement as h } from "react";
import { notFound } from "next/navigation";
import { getPlayerGameHistory } from "../../../../lib/server/profiles/getPlayerGameHistory.js";
import { GameHistoryView } from "../../../_features/profile/GameHistoryView.jsx";
import { getViewerAccountId } from "../../../_features/profile/viewerAccount.js";

const first = (value) => (Array.isArray(value) ? value[0] : value);

export const createGameHistoryPage = ({
  getPlayerGameHistory: loadHistory = getPlayerGameHistory,
  getViewerAccountId: getViewerAccountIdImpl = getViewerAccountId,
  notFoundImpl = notFound,
} = {}) =>
  async function GameHistoryPage({ params, searchParams }) {
    const query = (await searchParams) ?? {};
    const [history, viewerAccountId] = await Promise.all([
      // The first page only: older games load in place from the games API.
      loadHistory((await params)?.username, { opponents: first(query.opponents) }),
      getViewerAccountIdImpl(),
    ]);

    if (!history) {
      return notFoundImpl();
    }

    return h(GameHistoryView, {
      history,
      isOwnProfile: viewerAccountId != null && viewerAccountId === history.account.id,
    });
  };

const GameHistoryPage = createGameHistoryPage();

export default GameHistoryPage;

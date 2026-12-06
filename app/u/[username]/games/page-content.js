import { createElement as h } from "react";
import { notFound, redirect } from "next/navigation";
import { getPlayerGameHistory } from "../../../../lib/server/profiles/getPlayerGameHistory.js";
import { GameHistoryView } from "../../../_features/profile/GameHistoryView.jsx";
import { getViewerAccountId } from "../../../_features/profile/viewerAccount.js";
import { SiteAccountControl } from "../../../_features/account/SiteAccountMenu.jsx";
import { historyHref } from "../../../_features/profile/profileFormat.js";

const first = (value) => (Array.isArray(value) ? value[0] : value);

export const createGameHistoryPage = ({
  getPlayerGameHistory: loadHistory = getPlayerGameHistory,
  getViewerAccountId: getViewerAccountIdImpl = getViewerAccountId,
  notFoundImpl = notFound,
  redirectImpl = redirect,
} = {}) =>
  async function GameHistoryPage({ params, searchParams }) {
    const username = (await params)?.username;
    const query = (await searchParams) ?? {};
    const [history, viewerAccountId] = await Promise.all([
      // The first page only: older games load in place from the games API.
      loadHistory(username, { opponents: first(query.opponents) }),
      getViewerAccountIdImpl(),
    ]);

    if (!history) {
      return notFoundImpl();
    }
    // Other casing and earlier names lead to the current name, filter kept.
    if (history.account.currentUsername !== username) {
      return redirectImpl(historyHref(history.account.currentUsername, { opponents: history.opponents }));
    }

    return h(GameHistoryView, {
      history,
      isOwnProfile: viewerAccountId != null && viewerAccountId === history.account.id,
      accountControl: h(SiteAccountControl),
    });
  };

const GameHistoryPage = createGameHistoryPage();

export default GameHistoryPage;

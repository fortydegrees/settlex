import { createElement as h } from "react";
import { notFound, redirect } from "next/navigation";
import { getPlayerGameHistory } from "../../../../lib/server/profiles/getPlayerGameHistory.js";
import { usernameFromParam } from "../../../../lib/shared/username.js";
import { RouteFilterError } from "../../../ui/RouteFilterError.jsx";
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
    const username = usernameFromParam((await params)?.username);
    const query = (await searchParams) ?? {};
    let history, viewerAccountId;
    try {
      [history, viewerAccountId] = await Promise.all([
        loadHistory(username, { opponents: first(query.opponents) }),
        getViewerAccountIdImpl(),
      ]);
    } catch (error) {
      console.error("Failed to load game history", error);
      return h(RouteFilterError, {
        title: "Game history didn’t load", currentPath: historyHref(username), account: h(SiteAccountControl),
      });
    }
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

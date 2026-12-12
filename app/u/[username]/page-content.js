import { createElement as h } from "react";
import { notFound, redirect } from "next/navigation";
import { getPublicProfile } from "../../../lib/server/profiles/getPublicProfile.js";
import { usernameFromParam } from "../../../lib/shared/username.js";
import { PublicProfileView } from "../../_features/profile/PublicProfileView.jsx";
import { getViewerAccountId } from "../../_features/profile/viewerAccount.js";
import { profileHref } from "../../_features/profile/profileFormat.js";
import { SiteAccountControl } from "../../_features/account/SiteAccountMenu.jsx";

export const createProfilePage = ({
  getPublicProfile: getPublicProfileImpl = getPublicProfile,
  getViewerAccountId: getViewerAccountIdImpl = getViewerAccountId,
  notFoundImpl = notFound,
  redirectImpl = redirect,
} = {}) =>
  async function PublicProfilePage({ params }) {
    const username = usernameFromParam((await params)?.username);
    const [profile, viewerAccountId] = await Promise.all([
      getPublicProfileImpl(username),
      getViewerAccountIdImpl(),
    ]);

    if (!profile) {
      return notFoundImpl();
    }
    // One address per player: other casing and names they used before lead
    // to their current name.
    if (profile.account.currentUsername !== username) {
      return redirectImpl(profileHref(profile.account.currentUsername));
    }

    return h(PublicProfileView, {
      profile,
      isOwnProfile: viewerAccountId != null && viewerAccountId === profile.account.id,
      accountControl: h(SiteAccountControl),
    });
  };

const PublicProfilePage = createProfilePage();

export default PublicProfilePage;

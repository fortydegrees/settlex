import { createElement as h } from "react";
import { notFound } from "next/navigation";
import { getPublicProfile } from "../../../lib/server/profiles/getPublicProfile.js";
import { PublicProfileView } from "../../_features/profile/PublicProfileView.jsx";
import { getViewerAccountId } from "../../_features/profile/viewerAccount.js";

export const createProfilePage = ({
  getPublicProfile: getPublicProfileImpl = getPublicProfile,
  getViewerAccountId: getViewerAccountIdImpl = getViewerAccountId,
  notFoundImpl = notFound,
} = {}) =>
  async function PublicProfilePage({ params }) {
    const [profile, viewerAccountId] = await Promise.all([
      getPublicProfileImpl((await params)?.username),
      getViewerAccountIdImpl(),
    ]);

    if (!profile) {
      return notFoundImpl();
    }

    return h(PublicProfileView, {
      profile,
      isOwnProfile: viewerAccountId != null && viewerAccountId === profile.account.id,
    });
  };

const PublicProfilePage = createProfilePage();

export default PublicProfilePage;

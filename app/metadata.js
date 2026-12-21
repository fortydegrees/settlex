export const SITE_URL = "https://settlehex.com";
export const BRAND_NAME = "SettleHex";

// The filename includes the first 12 SHA-256 digits of the approved export.
// Change the URL with the artwork so cached previews can fetch the new bytes.
export const SHARE_IMAGE_PATH = "/share/settlehex-e2cba4e2ef21.jpg";
const SHARE_IMAGE = {
  url: SHARE_IMAGE_PATH,
  type: "image/jpeg",
  width: 1200,
  height: 630,
  alt: "The white SettleHex wordmark above red and blue cities, roads and ports on the game board.",
};

const HOME_TITLE = `Play 1v1 Catan online for free · ${BRAND_NAME}`;
const HOME_DESCRIPTION =
  "Play on balanced boards in your browser. Invite a friend with a private link, practise against a bot or log in for a ranked duel.";

export const WEBSITE_SCHEMA = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: BRAND_NAME,
  url: `${SITE_URL}/`,
};

// Next replaces the entire openGraph/twitter object when a page supplies one.
// Keep both cards complete, including the large image on private links.
function socialMetadata(title, description, url) {
  return {
    openGraph: {
      type: "website",
      siteName: BRAND_NAME,
      title,
      description,
      url,
      images: [SHARE_IMAGE],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [{ url: SHARE_IMAGE.url, alt: SHARE_IMAGE.alt }],
    },
  };
}

export const SITE_METADATA = {
  metadataBase: new URL(SITE_URL),
  title: { default: HOME_TITLE, template: `%s · ${BRAND_NAME}` },
  description: HOME_DESCRIPTION,
  applicationName: BRAND_NAME,
  ...socialMetadata(
    "SettleHex · Free 1v1 Catan online",
    "Play a friend, face a bot or join a ranked duel."
  ),
};

export const HOME_METADATA = {
  alternates: { canonical: "/" },
  openGraph: { ...SITE_METADATA.openGraph, url: "/" },
  twitter: SITE_METADATA.twitter,
};

function pageMetadata({
  path,
  title,
  description,
  shareTitle = title,
  shareDescription = description,
  noIndex = false,
}) {
  return {
    title,
    description,
    alternates: { canonical: path },
    ...socialMetadata(shareTitle, shareDescription, path),
    ...(noIndex && { robots: { index: false, follow: false } }),
  };
}

export const GUIDE_TITLE = "How to play 1v1 Catan on SettleHex";
export const ABOUT_METADATA = pageMetadata({
  path: "/about",
  title: { absolute: GUIDE_TITLE },
  description:
    "Learn the two-player rules for setup, trading, the robber and victory points. See how balanced boards and dice work.",
  shareTitle: GUIDE_TITLE,
  shareDescription: "Learn the rules for two players, from setup to scoring.",
});

export const LEADERBOARD_METADATA = pageMetadata({
  path: "/leaderboard",
  title: "1v1 leaderboard",
  description:
    "See ratings for ranked duels against other players and how many games it takes to join the leaderboard.",
  shareTitle: "SettleHex 1v1 leaderboard",
  shareDescription: "See player ratings for ranked duels.",
});

export const LOBBIES_METADATA = pageMetadata({
  path: "/lobbies",
  title: "Lobbies",
  shareTitle: "Open lobbies · SettleHex",
  description: "Check the rules and find an open seat.",
  noIndex: true,
});

// Invitations and games are shared before and after the players change.
// Keep previews independent of accounts, seats, settings and results.
export function createLobbyMetadata(lobbyID) {
  return pageMetadata({
    path: `/lobby/${encodeURIComponent(lobbyID ?? "")}`,
    title: "Game lobby",
    shareTitle: "Join me on SettleHex",
    description: "Open the lobby and take a seat as a guest.",
    noIndex: true,
  });
}

export function createMatchMetadata(matchID) {
  return pageMetadata({
    path: `/g/${encodeURIComponent(matchID ?? "")}`,
    title: "Game",
    shareTitle: "Watch a SettleHex game",
    description: "Follow the match live or see the replay.",
    noIndex: true,
  });
}

export function createProfileMetadata(username) {
  if (!username) return { title: "Profile" };
  return pageMetadata({
    path: `/u/${encodeURIComponent(username)}`,
    title: `${username}’s profile`,
    description: `SettleHex match history and results for ${username}.`,
  });
}

// Filters and pages share one canonical URL.
export function createGameHistoryMetadata(username) {
  if (!username) return { title: "Game history" };
  return pageMetadata({
    path: `/u/${encodeURIComponent(username)}/games`,
    title: `${username}’s game history`,
    description: `Finished SettleHex games and replays for ${username}.`,
  });
}

export const createRobotsMetadata = () => ({
  rules: {
    userAgent: "*",
    // Crawlers need to fetch /account and game links to see their noindex tag.
    allow: "/",
    disallow: ["/api/", "/dev/", "/catana/dev/"],
  },
  sitemap: `${SITE_URL}/sitemap.xml`,
});

export const createSitemapEntries = () => [{ url: `${SITE_URL}/` }, { url: `${SITE_URL}/about` }];

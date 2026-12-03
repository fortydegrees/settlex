"use client";

import Link from "next/link";
import { SITE_NAV_LINKS } from "../../ui/pageKit";
import { SystemAccountMenu } from "./SystemAccountMenu";
import skyTextStyles from "./HomeSkyText.module.css";

// The site's own pages lead the row (the homepage is Play, so it is left out).
// The outside links follow from desktop width, where the wordmark leaves room.
const HOME_TOP_LINKS = [
  ...SITE_NAV_LINKS.filter((link) => link.href !== "/"),
  {
    label: "About",
    href: "#about",
    wide: true,
  },
  {
    label: "Blog",
    href: "#blog",
    wide: true,
  },
  {
    label: "Discord",
    href: "#discord",
    wide: true,
  },
  {
    label: "Feedback",
    href: "#feedback",
    wide: true,
  },
];

export function SystemTopChrome({
  identity,
  accountStatus,
  hasIdentity,
  matchAlertDisplay,
  matchAlertLoading = false,
  matchAlertError = "",
  onMatchAlertAction = () => {},
  open,
  defaultOpen,
  onOpenChange,
  onEditIdentity,
  onOpenAccount,
  onOpenSignIn,
  onOpenSaveProfile,
  onSignOut,
}) {
  return (
    <div className="absolute right-3 top-3 z-30 flex items-center justify-end gap-ui-3 sm:right-6 sm:top-6">
      <nav
        className={`hidden items-center gap-ui-1 type-label md:flex ${skyTextStyles.nav}`}
        aria-label="Settlehex links"
      >
        {HOME_TOP_LINKS.map((link) => {
          const Anchor = link.href.startsWith("/") ? Link : "a";
          return (
            <Anchor
              key={link.label}
              href={link.href}
              className={`settlehex-ui-focus settlehex-ui-link ${link.wide ? "hidden lg:inline-flex" : "inline-flex"} min-h-[2.75rem] items-center rounded-small px-ui-2 ${skyTextStyles.link}`}
            >
              <span>
                {link.label}
              </span>
            </Anchor>
          );
        })}
      </nav>
      <SystemAccountMenu
        identity={identity}
        accountStatus={accountStatus}
        hasIdentity={hasIdentity}
        matchAlertDisplay={matchAlertDisplay}
        matchAlertLoading={matchAlertLoading}
        matchAlertError={matchAlertError}
        onMatchAlertAction={onMatchAlertAction}
        open={open}
        defaultOpen={defaultOpen}
        onOpenChange={onOpenChange}
        onEditIdentity={onEditIdentity}
        onOpenAccount={onOpenAccount}
        onOpenSignIn={onOpenSignIn}
        onOpenSaveProfile={onOpenSaveProfile}
        onSignOut={onSignOut}
      />
    </div>
  );
}

"use client";

import Link from "next/link";
import { SITE_NAV_LINKS } from "../../ui/pageKit";
import { SystemAccountMenu } from "./SystemAccountMenu";
import skyTextStyles from "./HomeSkyText.module.css";

const HOME_TOP_LINKS = SITE_NAV_LINKS.filter((link) => link.href !== "/");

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
        className={`flex items-center gap-ui-1 type-label ${skyTextStyles.nav}`}
        aria-label="Settlehex links"
      >
        {HOME_TOP_LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={`settlehex-ui-focus settlehex-ui-link inline-flex min-h-[2.75rem] items-center rounded-small px-ui-2 ${skyTextStyles.link}`}
          >
            {link.label}
          </Link>
        ))}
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

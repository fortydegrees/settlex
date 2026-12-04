import React from "react";
import { SiteAccountControl } from "./_features/account/SiteAccountMenu.jsx";
import { SiteStatusLinks, SiteStatusPage } from "./_features/site/SiteStatusPage.jsx";

export const metadata = { title: "Page not found" };

// Any unknown address, and any page that calls notFound().
export default function NotFound() {
  return (
    <SiteStatusPage
      variant="notFound"
      body="The link may be old, or the game or lobby it pointed to has ended."
      account={<SiteAccountControl />}
      actions={<SiteStatusLinks />}
    />
  );
}

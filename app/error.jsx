"use client";

import React, { useEffect } from "react";
import { SiteAccountControl } from "./_features/account/SiteAccountMenu.jsx";
import { SiteErrorActions, SiteStatusPage } from "./_features/site/SiteStatusPage.jsx";

// A page that threw while rendering. The root layout (and its providers) still
// stand, so the header keeps the account control.
export default function PageError({ error, reset }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <SiteStatusPage
      variant="error"
      title="Something went wrong"
      body="This page hit a problem on our side. Try again, or head back to the table."
      account={<SiteAccountControl />}
      actions={<SiteErrorActions onRetry={() => reset()} />}
    />
  );
}

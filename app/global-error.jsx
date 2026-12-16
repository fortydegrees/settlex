"use client";

import "./globals.css";
import React, { useEffect } from "react";
import localFont from "next/font/local";
import { Button } from "./ui/Button";
import { SiteStatusPage } from "./_features/site/SiteStatusPage.jsx";

const outfit = localFont({
  src: "./fonts/Outfit-Variable.woff2",
  weight: "100 900",
  variable: "--font-outfit",
  display: "swap",
  adjustFontFallback: false,
  fallback: ["ui-rounded", "system-ui", "sans-serif"],
});

// The root layout itself failed, so it replaces the whole document: no
// providers, hence no account control, and a full reload to recover.
export default function GlobalError({ error }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en" className={outfit.variable}>
      <body className={outfit.className}>
        <div className="settlehex-ui-root">
          <SiteStatusPage
            variant="error"
            title="Something went wrong"
            body="SettleHex hit a problem loading. Reload to try again."
            actions={
              <Button variant="primary" size="sm" onClick={() => window.location.reload()}>
                Reload
              </Button>
            }
          />
        </div>
      </body>
    </html>
  );
}

import React from "react";
import { PageFrame, PageSection } from "../../ui/PageFrame";
import { Button } from "../../ui/Button";
import { PageState } from "../../ui/PageState";
import { ProfileLinkButton } from "../profile/ProfileParts.jsx";

// A whole page that is only a message: not found, or a page that failed. It
// keeps the site header, so the visitor can still get anywhere from here.
export function SiteStatusPage({ variant, title, body, actions, account = null }) {
  return (
    <PageFrame width="narrow" account={account}>
      <PageSection>
        <PageState variant={variant} headingLevel={1} title={title} body={body} actions={actions} />
      </PageSection>
    </PageFrame>
  );
}

// The way back from a dead end: the two public sections.
export function SiteStatusLinks() {
  return (
    <>
      <ProfileLinkButton href="/" variant="primary">Play</ProfileLinkButton>
      <ProfileLinkButton href="/lobbies">Browse lobbies</ProfileLinkButton>
    </>
  );
}

// After a page error: retry first, then a quiet way home.
export function SiteErrorActions({ onRetry }) {
  return (
    <>
      <Button variant="primary" size="sm" onClick={onRetry}>
        Try again
      </Button>
      <ProfileLinkButton href="/">Go to Play</ProfileLinkButton>
    </>
  );
}

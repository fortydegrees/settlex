import React from "react";
import { PageFrame, PageSection } from "../../ui/PageFrame";
import { Button } from "../../ui/Button";
import { PageState } from "../../ui/PageState";
import { MissingTile } from "./MissingTile";
import { ProfileLinkButton } from "../profile/ProfileParts.jsx";

// A whole page that is only a message: not found, or a page that failed. It
// keeps the site header, so the visitor can still get anywhere from here.
export function SiteStatusPage({ variant, title, body, actions, account = null }) {
  return (
    <PageFrame width="narrow" account={account}>
      {variant === "notFound" ? (
        <div className="my-auto flex flex-col items-center pb-ui-6 text-center">
          <MissingTile />
          <h1 className="settlehex-ui-sky-ink mt-ui-6 type-page">
            <span className="sr-only">404. </span>{title ?? "Page not found"}
          </h1>
          <p className="settlehex-ui-sky-ink mt-ui-2 max-w-sm text-balance type-body">
            {body ?? "The link may be old or the page may have moved."}
          </p>
          <div className="mt-ui-6 flex flex-wrap justify-center gap-ui-3">{actions}</div>
        </div>
      ) : (
        <PageSection>
          <PageState variant={variant} headingLevel={1} title={title} body={body} actions={actions} />
        </PageSection>
      )}
    </PageFrame>
  );
}

// The way back from a dead end: the two public sections.
export function SiteStatusLinks() {
  return (
    <>
      <ProfileLinkButton href="/" variant="primary">Back to play</ProfileLinkButton>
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

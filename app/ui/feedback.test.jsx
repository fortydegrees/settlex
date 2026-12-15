import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { InlineNotice } from "./InlineNotice";
import { PendingLabel } from "./PendingLabel";

describe("inline feedback", () => {
  it("does not offer recovery or announce anything before a failure", () => {
    expect(renderToStaticMarkup(
      <InlineNotice actions={<button>Retry</button>}>{""}</InlineNotice>
    )).toBe("");
  });

  it("keeps the recovery action outside the announcement", () => {
    const html = renderToStaticMarkup(
      <InlineNotice role="status" actions={<button>Retry</button>}>Delivery failed</InlineNotice>
    );
    expect(html).toMatch(/role="status"[^>]*>Delivery failed<\/span>.*<button>Retry/);
  });

  it.each([false, true])("exposes only the current filter label when pending is %s", pending => {
    const html = renderToStaticMarkup(
      <PendingLabel pending={pending} pendingLabel="Updating…" announce>Results</PendingLabel>
    );
    const hidden = html.match(/<span[^>]*aria-hidden="true"[^>]*>(.*?<\/span>)/)?.[1];
    if (pending) {
      expect(hidden).toContain("Results");
      expect(html).not.toMatch(/role="status"[^>]*aria-hidden/);
    } else {
      expect(html).toMatch(/role="status"[^>]*aria-hidden="true"/);
      expect(hidden).not.toContain("Results");
    }
  });

  it("does not add a second status announcement inside a busy button", () => {
    const html = renderToStaticMarkup(
      <PendingLabel pending pendingLabel="Sending…">Send</PendingLabel>
    );
    expect(html).not.toContain('role="status"');
  });
});

import React from "react";
import { expect, userEvent, waitFor, within } from "@storybook/test";
import { Button } from "./Button";
import { Banner } from "./Banner";
import { Panel } from "./Panel";

const meta = {
  title: "Components/Feedback and containers",
  component: Banner,
};

export default meta;

export const NeutralBanner = {
  args: {
    title: "Looking for another player",
    body: "We’ll keep this table ready while you wait.",
  },
};

export const DangerBanner = {
  args: {
    variant: "danger",
    title: "Couldn’t rejoin this match",
    body: "Return to the lobby and try again.",
  },
};

export const BannerWithActions = {
  render: () => (
    <Banner
      title="Match alerts are paused"
      body="Turn them back on to hear when another player arrives."
      actions={
        <>
          <Button variant="ghost" size="sm">Not now</Button>
          <Button size="sm">Resume alerts</Button>
        </>
      }
    />
  ),
};

// Close and Open from the interaction grammar: the banner arrives, and on
// Dismiss leaves in 160ms while the content below folds up instead of jumping.
function BannerPresenceDemo() {
  const [error, setError] = React.useState("The table you picked is already full.");
  return (
    <div className="max-w-md">
      <Button
        variant="secondary"
        size="sm"
        onClick={() => setError((current) => (current ? null : "The table you picked is already full."))}
      >
        {error ? "Clear error" : "Show error"}
      </Button>
      <Banner
        show={Boolean(error)}
        variant="danger"
        title="Match error"
        body={error}
        className="mt-ui-4"
        actions={
          <Button variant="subtle" size="sm" onClick={() => setError(null)}>
            Dismiss
          </Button>
        }
      />
      <p className="mt-ui-4 type-body-small text-ink-secondary">
        This paragraph slides up when the banner leaves, and back down when it returns.
      </p>
    </div>
  );
}

export const BannerArrivesAndLeaves = {
  render: () => <BannerPresenceDemo />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Dismiss" }));
    await waitFor(() => expect(canvas.queryByText("Match error")).not.toBeInTheDocument());
    await userEvent.click(canvas.getByRole("button", { name: "Show error" }));
    await waitFor(() => expect(canvas.getByText("Match error")).toBeVisible());
  },
};

export const PanelWithHeaderAction = {
  render: () => (
    <div className="max-w-xl">
      <Panel
        title="Open table"
        right={<Button variant="subtle" size="sm">Refresh</Button>}
      >
        <p className="type-body-small text-ink-secondary">
          One seat is open. Join when you’re ready to start the duel.
        </p>
      </Panel>
    </div>
  ),
};

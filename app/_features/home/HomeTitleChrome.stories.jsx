import { useState } from "react";
import {
  expect,
  fn,
  userEvent,
  waitFor,
  within,
} from "@storybook/test";
import {
  guestIdentity,
  matchAlertFixtures,
  savedIdentity,
} from "../dev/storybook/accountFixtures";
import { publicReleaseInfo } from "./releaseInfo";
import { SETTLEHEX_TABLE_BACKGROUND } from "../theme/backgrounds";
import {
  buildSystemActions,
  HomeTitleChrome,
  SYSTEM_ACTIONS,
} from "./HomeTitleChrome";

const callbacks = {
  onMatchAlertAction: fn(),
  onOpenAccount: fn(),
  onOpenSaveProfile: fn(),
  onOpenSignIn: fn(),
  onSignOut: fn(),
  onSelectMode: fn(),
};

function HomeTitleChromeHarness(args) {
  const initialActionId = (args.systemActions ?? SYSTEM_ACTIONS).some(
    (action) => action.id === args.activeActionId
  )
    ? args.activeActionId
    : null;
  const [activeActionId, setActiveActionId] = useState(initialActionId);
  const [releaseOpen, setReleaseOpen] = useState(
    Boolean(args.releaseOpen)
  );

  return (
    <div
      className="relative min-h-screen overflow-hidden"
      style={{ background: SETTLEHEX_TABLE_BACKGROUND }}
    >
      <HomeTitleChrome
        {...args}
        activeActionId={activeActionId}
        isBusy={activeActionId != null}
        releaseInfo={args.releaseInfo ?? publicReleaseInfo}
        releaseOpen={releaseOpen}
        onReleaseOpenChange={setReleaseOpen}
        onSelectMode={(mode) => {
          setActiveActionId(mode);
          args.onSelectMode(mode);
        }}
      />
    </div>
  );
}

const signedOutArgs = {
  identity: guestIdentity,
  accountStatus: "guest",
  hasIdentity: false,
  matchAlertDisplay: matchAlertFixtures.off,
  activeActionId: null,
};

const meta = {
  title: "Composed Surfaces/Lobby & Matchmaking/Homepage Title Chrome",
  component: HomeTitleChrome,
  parameters: { layout: "fullscreen" },
  render: (args) => <HomeTitleChromeHarness {...args} />,
  args: {
    ...signedOutArgs,
    ...callbacks,
  },
  argTypes: {
    identity: { control: false },
    accountStatus: { control: false },
    hasIdentity: { control: false },
    matchAlertDisplay: { control: false },
    matchAlertLoading: { control: false },
    matchAlertError: { control: false },
    activeActionId: { control: false },
    isBusy: { control: false },
    releaseInfo: { control: false },
    releaseOpen: { control: false },
  },
};

export default meta;

export const ClarityIdle = {};

export const ClarityThreeModesIdle = {
  args: { systemActions: buildSystemActions({ botEnabled: true }) },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement);
    expect(screen.getByRole("button", { name: "Ranked 1v1" })).toHaveAccessibleDescription("Sign in to find a match");
    expect(screen.getByRole("button", { name: "Play vs Bot" })).toHaveAccessibleDescription("Start now as a guest");
    expect(screen.getByRole("button", { name: "Play a Friend" })).toHaveAccessibleDescription("Share a private link");
  },
};

export const ClarityBot006Starting = {
  args: {
    systemActions: buildSystemActions({ botEnabled: true }),
    activeActionId: "bot-v2",
  },
};

export const SignedOutIdle = {
  play: async ({ canvasElement, args }) => {
    const screen = within(canvasElement);
    args.onSelectMode.mockClear();
    await userEvent.click(
      screen.getByRole("button", { name: /Ranked 1v1/ })
    );
    expect(args.onSelectMode).toHaveBeenCalledWith("queue");
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /Ranked 1v1/ })).toHaveAttribute("aria-busy", "true")
    );
  },
};

export const GuestFindingOnline = {
  args: {
    identity: guestIdentity,
    accountStatus: "guest",
    hasIdentity: true,
    matchAlertDisplay: matchAlertFixtures.pausedResumable,
    activeActionId: "queue",
  },
};

export const ClaimedCreatingFriend = {
  args: {
    identity: savedIdentity,
    accountStatus: "claimed",
    hasIdentity: true,
    matchAlertDisplay: matchAlertFixtures.active,
    activeActionId: "friend",
  },
};

export const ClaimedStartingBot = {
  args: {
    identity: savedIdentity,
    accountStatus: "claimed",
    hasIdentity: true,
    matchAlertDisplay: matchAlertFixtures.active,
    systemActions: buildSystemActions({ botEnabled: true }),
    activeActionId: "bot-v2",
  },
};

export const Bot006Available = {
  args: {
    identity: savedIdentity,
    accountStatus: "claimed",
    hasIdentity: true,
    matchAlertDisplay: matchAlertFixtures.active,
    activeActionId: null,
    systemActions: buildSystemActions({ botEnabled: true }),
  },
  play: async ({ canvasElement, args }) => {
    const screen = within(canvasElement);
    expect(screen.getByRole("button", { name: "Ranked 1v1" })).not.toHaveAccessibleDescription();
    expect(screen.getByRole("button", { name: "Play vs Bot" })).not.toHaveAccessibleDescription();
    expect(screen.getByRole("button", { name: "Play a Friend" })).not.toHaveAccessibleDescription();
    args.onSelectMode.mockClear();
    await userEvent.click(
      screen.getByRole("button", { name: /Play vs Bot/ })
    );
    expect(args.onSelectMode).toHaveBeenCalledWith("bot-v2");
  },
};

export const ReleaseNotesOpen = {
  args: {
    ...signedOutArgs,
    releaseOpen: true,
  },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    if (canvasElement.ownerDocument.defaultView.innerWidth < 1100) {
      expect(
        screen.queryByRole("button", {
          name: `Show release notes for ${publicReleaseInfo.releaseLabel}`,
        })
      ).not.toBeInTheDocument();
      return;
    }
    const trigger = screen.getByRole("button", {
      name: `Show release notes for ${publicReleaseInfo.releaseLabel}`,
    });
    await waitFor(() =>
      expect(screen.getByText("Latest update")).toBeVisible()
    );
    await userEvent.click(trigger);
    await waitFor(() =>
      expect(screen.queryByText("Latest update")).not.toBeInTheDocument()
    );
    await userEvent.click(trigger);
    await waitFor(() =>
      expect(screen.getByText("Latest update")).toBeVisible()
    );
  },
};

export const Mobile = {
  args: {
    identity: guestIdentity,
    accountStatus: "guest",
    hasIdentity: true,
    matchAlertDisplay: matchAlertFixtures.off,
    activeActionId: null,
  },
  parameters: {
    viewport: { defaultViewport: "settlehexMobile" },
  },
};

export const LongReleaseNotes = {
  args: {
    releaseOpen: true,
    releaseInfo: {
      ...publicReleaseInfo,
      title: "A longer release title with several improvements across the table",
      highlights: [
        "Long release-note copy should wrap comfortably without crowding the metadata marker or the panel edge.",
        "This is a Storybook layout fixture, not a production release announcement.",
        "The third highlight keeps the bottom build label reachable on shorter desktop viewports.",
        "This fourth fixture highlight should stay outside the three-highlight preview.",
      ],
    },
  },
};

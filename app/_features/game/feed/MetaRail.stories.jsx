import React, { useState } from "react";
import { expect, userEvent, waitFor, within } from "@storybook/test";
import { Button } from "../../../ui/Button";
import { DesktopMetaDock, MobileMetaRail } from "./LeftMetaRail";
import { LEFT_META_RAIL_DESKTOP_STORAGE_KEY } from "./leftMetaRailPreferences";

const meta = {
  title: "Composed Surfaces/Gameplay/Meta Rail",
  parameters: { layout: "fullscreen" },
};
export default meta;
const players = { "0": { name: "HarbourFox", emoji: "🦊", color: "blue" } };
const entries = [{ id: "roll", type: "roll", actorId: "0", data: { dice: [3, 4] } }];
const initialMessages = [{ id: "m1", sender: "0", payload: "Good luck!" }];

// Only the caller state/transport is local. All panel, drawer and transition
// behavior below belongs to the production rail and feed components.
function RailFixture({ mobile = false, readOnly = false, uncontrolled = false }) {
  const [mounted, setMounted] = useState(true);
  const [activePanel, setActivePanel] = useState(null);
  const [chatMessages, setChatMessages] = useState(initialMessages);
  const props = {
    entries, logPlayerMap: players, themeId: "classic", playerID: readOnly ? null : "0",
    bgioProps: {
      chatMessages,
      sendChatMessage: readOnly ? undefined : (payload) => setChatMessages((current) => [
        ...current, { id: String(current.length), sender: "0", payload },
      ]),
    },
  };
  return (
    <div className="p-ui-4">
      <Button variant="utility" onClick={() => setMounted((value) => !value)}>{mounted ? "Unmount rail" : "Mount rail"}</Button>
      {mobile && !uncontrolled && <>
        <Button variant="utility" onClick={() => setActivePanel((value) => value === "log" ? null : "log")}>Toggle log</Button>
        <Button variant="utility" onClick={() => setActivePanel((value) => value === "chat" ? null : "chat")}>Toggle chat</Button>
      </>}
      {mounted && (mobile
        ? <MobileMetaRail {...props} isPhoneLayout initialActivePanel={uncontrolled ? "chat" : null}
            {...(uncontrolled ? {} : { mobileActivePanel: activePanel, onMobileActivePanelChange: setActivePanel })} />
        : <DesktopMetaDock {...props} />)}
    </div>
  );
}

const done = (canvas) => { canvas.dataset.railAssertions = "passed"; };
const start = (canvas) => { canvas.dataset.railAssertions = "running"; };
const isolatedPrefs = () => {
  const previous = localStorage.getItem(LEFT_META_RAIL_DESKTOP_STORAGE_KEY);
  localStorage.removeItem(LEFT_META_RAIL_DESKTOP_STORAGE_KEY);
  return () => {
    if (previous === null) localStorage.removeItem(LEFT_META_RAIL_DESKTOP_STORAGE_KEY);
    else localStorage.setItem(LEFT_META_RAIL_DESKTOP_STORAGE_KEY, previous);
  };
};

export const DesktopPersistenceAndKeyboard = {
  parameters: { viewport: { defaultViewport: "settlehexDesktop" } },
  beforeEach: isolatedPrefs,
  render: () => <RailFixture />,
  play: async ({ canvasElement }) => {
    start(canvasElement);
    const screen = within(canvasElement);
    const composer = await screen.findByRole("textbox", { name: "Chat message" });
    await userEvent.type(composer, "Draft survives minimizing");
    const minimize = screen.getByRole("button", { name: "Minimize Chat" });
    minimize.focus();
    await expect(minimize).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(screen.queryByRole("textbox", { name: "Chat message" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Minimize Game Log" })).toHaveAttribute("aria-expanded", "true");
    const restore = screen.getByRole("button", { name: "Chat", exact: true });
    restore.focus();
    await expect(restore).toHaveFocus();
    await userEvent.keyboard(" ");
    expect(screen.getByRole("button", { name: "Minimize Chat" })).toHaveAttribute("aria-expanded", "true");
    await expect(composer).toHaveValue("Draft survives minimizing");
    await userEvent.clear(composer);
    await userEvent.type(composer, "Local rail message{enter}");
    await waitFor(() => expect(screen.getByText("Local rail message")).toBeVisible());
    await expect(composer).toHaveValue("");
    await userEvent.click(screen.getByRole("button", { name: "Minimize Game Log" }));
    expect(screen.getByRole("button", { name: "Game Log", exact: true })).toHaveAttribute("aria-expanded", "false");
    await expect(JSON.parse(localStorage.getItem(LEFT_META_RAIL_DESKTOP_STORAGE_KEY)).openPanels).toEqual(["chat"]);
    await userEvent.click(screen.getByRole("button", { name: "Unmount rail" }));
    await userEvent.click(screen.getByRole("button", { name: "Mount rail" }));
    expect(screen.getByRole("button", { name: "Game Log", exact: true })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("button", { name: "Minimize Chat" })).toHaveAttribute("aria-expanded", "true");
    const restoreLog = screen.getByRole("button", { name: "Game Log", exact: true });
    restoreLog.focus();
    await userEvent.keyboard("{Enter}");
    expect(screen.getByRole("button", { name: "Minimize Game Log" })).toHaveAttribute("aria-expanded", "true");
    done(canvasElement);
  },
};

export const DesktopWidthAndCollapse = {
  parameters: { viewport: { defaultViewport: "settlehexDesktop" } },
  beforeEach: isolatedPrefs,
  render: () => <RailFixture />,
  play: async ({ canvasElement }) => {
    start(canvasElement);
    const screen = within(canvasElement);
    const widthControl = () => screen.getByRole("separator", { name: "Resize game log and chat width" });
    const frame = (name) => screen.getByRole("region", { name, exact: true });
    const log = frame("Game Log");
    const chat = frame("Chat");
    const initial = log.offsetWidth;
    widthControl().focus();
    await userEvent.keyboard("{Home}{ArrowLeft}");
    await waitFor(() => expect(log.offsetWidth).toBe(300));
    expect(chat.offsetWidth).toBe(300);
    await userEvent.keyboard("{ArrowRight}");
    const resized = Math.min(312, Number(widthControl().getAttribute("aria-valuemax")));
    await waitFor(() => expect(log.offsetWidth).toBe(resized));
    expect(chat.offsetWidth).toBe(log.offsetWidth);

    const transcript = chat.querySelector(".chat-panel-scroll");
    const height = transcript.clientHeight;
    await userEvent.click(screen.getByRole("button", { name: "Minimize Chat" }));
    const icon = screen.getByRole("button", { name: "Chat", exact: true }).querySelector("svg");
    const body = chat.querySelector("[data-meta-feed-panel]");
    // The composer must not rise through the messages or share a frame
    // with the incoming icon, even partway through the transition.
    do {
      await new Promise(resolve => requestAnimationFrame(resolve));
      expect(transcript.clientHeight).toBe(height);
      if (Number(getComputedStyle(icon).opacity) > 0) expect(body).not.toBeVisible();
    } while (chat.getAnimations().length);
    expect(chat.offsetWidth).toBe(chat.offsetHeight);
    await userEvent.click(screen.getByRole("button", { name: "Unmount rail" }));
    await userEvent.click(screen.getByRole("button", { name: "Mount rail" }));
    expect(frame("Game Log").offsetWidth).toBe(resized);
    await userEvent.click(screen.getByRole("button", { name: "Chat", exact: true }));
    await waitFor(() => expect(frame("Chat").offsetWidth).toBe(resized));
    widthControl().focus();
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(frame("Game Log").offsetWidth).toBe(initial));
    expect(frame("Chat").offsetWidth).toBe(initial);
    done(canvasElement);
  },
};

export const DesktopReadOnly = {
  parameters: { viewport: { defaultViewport: "settlehexDesktop" } },
  beforeEach: isolatedPrefs,
  render: () => <RailFixture readOnly />,
  play: async ({ canvasElement }) => {
    start(canvasElement);
    const screen = within(canvasElement);
    await expect(await screen.findByText("Good luck!")).toBeVisible();
    expect(screen.queryByRole("textbox", { name: "Chat message" })).not.toBeInTheDocument();
    done(canvasElement);
  },
};

const mobilePlay = async ({ canvasElement, args }) => {
  start(canvasElement);
  const screen = within(canvasElement.ownerDocument.body);
  const controls = within(canvasElement);
  await controls.findByRole("button", { name: "Unmount rail" });
  if (!args.uncontrolled) await userEvent.click(controls.getByRole("button", { name: "Toggle log" }));
  const tab = await screen.findByRole("tab", { name: args.uncontrolled ? "Chat" : "Game Log", exact: true });
  await expect(tab).toHaveAttribute("aria-selected", "true");
  tab.focus();
  await expect(tab).toHaveFocus();
  await userEvent.click(screen.getByRole("tab", { name: "Chat", exact: true }));
  if (args.readOnly) {
    await expect(await screen.findByText("Good luck!")).toBeVisible();
    expect(screen.queryByRole("textbox", { name: "Chat message" })).not.toBeInTheDocument();
  } else {
    const composer = screen.getByRole("textbox", { name: "Chat message" });
    await userEvent.type(composer, "Mobile rail message{enter}");
    await waitFor(() => expect(screen.getByText("Mobile rail message")).toBeVisible());
    await expect(composer).toHaveValue("");
  }
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("tab", { name: "Chat", exact: true })).not.toBeInTheDocument());
  if (!args.uncontrolled) {
    const trigger = controls.getByRole("button", { name: "Toggle chat" });
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    await expect(await screen.findByRole("tab", { name: "Chat", exact: true })).toHaveAttribute("aria-selected", "true");
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(screen.queryByRole("tab", { name: "Chat", exact: true })).not.toBeInTheDocument());
  }
  done(canvasElement);
};
export const MobileControlled = { args: { mobile: true }, render: (args) => <RailFixture {...args} />, play: mobilePlay };
export const MobileUncontrolledReadOnly = { args: { mobile: true, uncontrolled: true, readOnly: true }, render: (args) => <RailFixture {...args} />, play: mobilePlay };

export const MinimizedPanels = {
  parameters: { viewport: { defaultViewport: "settlehexDesktop" } },
  beforeEach: isolatedPrefs,
  render: () => <RailFixture />,
  play: async ({ canvasElement }) => {
    start(canvasElement);
    const screen = within(canvasElement);
    await userEvent.click(await screen.findByRole("button", { name: "Minimize Chat" }));
    await userEvent.click(screen.getByRole("button", { name: "Minimize Game Log" }));
    for (const name of ["Chat", "Game Log"]) {
      expect(screen.getByRole("button", { name, exact: true })).toHaveAttribute("aria-expanded", "false");
    }
    expect(screen.queryByRole("textbox", { name: "Chat message" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Unmount rail" }));
    expect(screen.queryByRole("region", { name: "Game feed" })).not.toBeInTheDocument();
    done(canvasElement);
  },
};

function PreloadFixture() {
  const [mounted, setMounted] = useState(false);
  return <div className="p-ui-4">
    <Button onClick={() => setMounted((value) => !value)}>{mounted ? "Unmount preload" : "Mount preload"}</Button>
    {mounted && <MobileMetaRail isPhoneLayout />}
  </div>;
}
export const UnmountCancelsPreload = {
  args: { fallback: false },
  render: () => <PreloadFixture />,
  play: async ({ canvasElement, args }) => {
    start(canvasElement);
    const screen = within(canvasElement);
    await screen.findByRole("button", { name: "Mount preload" });
    const originalSet = window.setTimeout;
    const originalClear = window.clearTimeout;
    const originalIdle = window.requestIdleCallback;
    const originalCancel = window.cancelIdleCallback;
    const pending = new Set();
    let nextId = 0;
    window.requestIdleCallback = () => { const id = ++nextId; pending.add(id); return id; };
    window.cancelIdleCallback = (id) => { pending.delete(id); };
    if (args.fallback) {
      window.requestIdleCallback = undefined;
      window.setTimeout = (callback, delay, ...values) => {
        const id = originalSet(callback, delay, ...values);
        if (delay === 1500) pending.add(id);
        return id;
      };
      window.clearTimeout = (id) => { pending.delete(id); return originalClear(id); };
    }
    try {
      await userEvent.click(screen.getByRole("button", { name: "Mount preload" }));
      expect(pending.size).toBe(1);
      await userEvent.click(screen.getByRole("button", { name: "Unmount preload" }));
      expect(pending.size).toBe(0);
    } finally {
      window.setTimeout = originalSet;
      window.clearTimeout = originalClear;
      window.requestIdleCallback = originalIdle;
      window.cancelIdleCallback = originalCancel;
    }
    done(canvasElement);
  },
};

export const UnmountCancelsFallbackPreload = { ...UnmountCancelsPreload, args: { fallback: true } };

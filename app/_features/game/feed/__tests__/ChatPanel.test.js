import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ChatPanel } from "../ChatPanel";
import { ChatMuteContext } from "../PlayerChatMenu";
import { PlayerAvatarEmoji } from "../../../account/PlayerAvatarEmoji";

vi.mock("../../../../ui/Popover", () => ({
  Popover: ({ triggerContent, triggerAriaLabel }) =>
    React.createElement("button", { "aria-label": triggerAriaLabel }, triggerContent),
}));

describe("ChatPanel", () => {
  it("collapses a muted visitor's chat across renames, leaving activity and other senders intact", () => {
    const markup = renderToStaticMarkup(React.createElement(ChatMuteContext.Provider,
      { value: { muted: new Set(["visitor"]) } }, React.createElement(ChatPanel, {
        playerID: "self",
        playerMap: {
          a: { name: "Alex", chatKey: "visitor" },
          b: { name: "NewName", chatKey: "visitor" },
          c: { name: "Alex", chatKey: "someone-else" },
          d: { name: "Me", isYou: true },
        },
        chatMessages: [
          { id: "a", sender: "a", payload: "hidden one" },
          { id: "b", sender: "b", payload: "hidden two" },
          { id: "c", sender: "c", payload: "still visible" },
          { id: "d", sender: "d", payload: "my message" },
          { id: "e", kind: "activity", payload: "Alex joined." },
        ],
      })));
    expect(markup).not.toContain("hidden one");
    expect(markup).not.toContain("hidden two");
    expect(markup).toContain("still visible");
    expect(markup).toContain("Alex joined.");
    expect(markup).toContain("my message");
    expect(markup).not.toContain("Player options for Me");
    expect(markup.match(/Muted/g)).toHaveLength(1);
  });

  it("keeps the composer visible and disabled while a lobby opens", () => {
    const markup = renderToStaticMarkup(React.createElement(ChatPanel, { composerDisabled: true }));
    expect(markup).toMatch(/<input\b[^>]*\bdisabled=""/);
  });

  it("renders a caller-owned draft in the writable composer", () => {
    const markup = renderToStaticMarkup(React.createElement(ChatPanel, {
      playerID: "0", sendChatMessage: () => {},
      draft: { text: "Retained across hosts" }, onDraftChange: () => {},
    }));
    expect(markup).toContain('value="Retained across hosts"');
  });

  it("keeps a blocked draft out of the input and feed until the sender chooses Edit", () => {
    const markup = renderToStaticMarkup(React.createElement(ChatPanel, {
      playerID: "0", sendChatMessage: () => {},
      draft: { text: "", blockedText: "private rejected text" }, onDraftChange: () => {},
    }));
    expect(markup).toContain('value=""');
    expect(markup).not.toContain("private rejected text");
    expect(markup).toContain("Message blocked by filter.");
    expect(markup).toContain(">Edit</button>");
  });

  it("renders live chat messages with a footer composer inside the chat panel", () => {
    const markup = renderToStaticMarkup(
      React.createElement(ChatPanel, {
        playerID: "1",
        chatMessages: [
          { id: "m1", sender: "1", payload: "Ready to play?" },
          { id: "m2", sender: "2", payload: { message: "Let's go!" } },
        ],
        sendChatMessage: () => {},
        playerMap: {
          "1": { name: "Ada", emoji: "🦊", color: "blue" },
          "2": { name: "Bren", emoji: "🐻", color: "rose" },
        },
        themeId: "classic",
      })
    );

    expect(markup).toContain("Chat");
    expect(markup).toContain("Ada");
    for (const emoji of ["🦊", "🐻"]) {
      const artwork = renderToStaticMarkup(React.createElement(PlayerAvatarEmoji, { emoji }));
      expect(artwork).not.toBe("");
      expect(markup).toContain(artwork);
    }
    expect(markup).toContain("Ready to play?");
    expect(markup).toContain("Let&#x27;s go!");
    expect(markup).toContain('placeholder="Message..."');
  });

  it("reserves a disabled composer while the lobby is opening", () => {
    const markup = renderToStaticMarkup(React.createElement(ChatPanel, { playerID: "self", composerDisabled: true }));
    expect(markup).toMatch(/<input\b[^>]*\bdisabled/);
  });

  it.each([null, "1"])("omits the composer when sending is unavailable (player %s)", (playerID) => {
    const markup = renderToStaticMarkup(
      React.createElement(ChatPanel, {
        playerID,
        chatMessages: [],
        playerMap: {
          "1": { name: "Ada", emoji: "🦊", color: "blue" },
        },
        themeId: "classic",
      })
    );

    expect(markup).toContain("Messages will appear here.");
    expect(markup).not.toContain("<input");
    expect(markup).not.toContain("<form");
    expect(markup).not.toContain("Spectators can read chat only");
    expect(markup).not.toContain('placeholder="Read-only"');
  });

});

it("keeps a welcome line before live desktop replies and out of read-only or replay history", () => {
  const render = (props) => renderToStaticMarkup(React.createElement(ChatPanel, {
    desktopFeed: true, playerID: "0", sendChatMessage: () => {}, ...props,
  }));
  const welcome = "Welcome to SettleHex! Say hi!";
  expect(render({})).toContain(welcome);
  const replied = render({ chatMessages: [{ id: "msg", sender: "1", payload: "Hi there!" }] });
  expect(replied).toContain(welcome);
  expect(replied.indexOf(welcome)).toBeLessThan(replied.indexOf("Hi there!"));
  expect(render({ arrivalMode: "quiet" })).not.toContain(welcome);
  expect(render({ arrivalMode: "quiet" })).toContain("No chat recorded for this game.");
  expect(render({ playerID: null })).not.toContain(welcome);
  expect(render({ desktopFeed: false })).not.toContain(welcome);
});

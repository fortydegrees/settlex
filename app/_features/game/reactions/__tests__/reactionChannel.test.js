import { expect, it, vi } from "vitest";
import { AVATAR_REACTIONS, isReactionPayload } from "../../../../../lib/shared/avatarReactions";
import { createReactionChannel } from "../reactionChannel";

it("accepts only the ten preset symbols in a reaction-only payload", () => {
  expect(new Set(AVATAR_REACTIONS).size).toBe(10);
  for (const reaction of AVATAR_REACTIONS) expect(isReactionPayload({ reaction })).toBe(true);
  for (const payload of [null, "👍", ["👍"], { message: "👍" }, { reaction: "🤔" },
    { reaction: "👎", message: "extra" }, { reaction: ["👀"] }, { reaction: "👍", sender: "1" }]) {
    expect(isReactionPayload(payload)).toBe(false);
  }
});

it("routes only new matching reactions to the subscribed portrait and leaves ordinary chat alone", () => {
  const channel = createReactionChannel("m");
  const normal = vi.fn();
  const { transportDataCallback: receive } = channel.wrap(opts => opts)({ transportDataCallback: normal });
  const react = (match, sender) => receive({ type: "chat", args: [match, { sender, payload: { reaction: "👍" } }] });
  const show = vi.fn();
  react("m", "1");
  const mute = channel.subscribe("1", show);
  react("other", "1");
  react("m", "2");
  expect(show).not.toHaveBeenCalled();
  react("m", "1");
  mute();
  react("m", "1");
  const unsubscribe = channel.subscribe("1", show);
  expect(show.mock.calls).toEqual([["👍"]]);
  expect(normal).not.toHaveBeenCalled();
  const chat = { type: "chat", args: ["m", { sender: "1", payload: "👍" }] };
  const update = { type: "update", args: ["m", {}] };
  receive(chat);
  receive(update);
  expect(normal.mock.calls).toEqual([[chat], [update]]);
  unsubscribe();
});

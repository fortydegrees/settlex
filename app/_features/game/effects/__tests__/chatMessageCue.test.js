import { describe, expect, it } from "vitest";
import { CHAT_CUE_QUIET_MS, getChatMessageCueDecision } from "../chatMessageCue";

const message = (id, sender, text = "hi") => ({ id, sender, payload: text });

const run = (steps, playerID = "0") => {
  let prevState;
  return steps.map(({ messages, now }) => {
    const decision = getChatMessageCueDecision({ chatMessages: messages, playerID, now, prevState });
    prevState = decision.nextState;
    return decision.play;
  });
};

describe("chat message cue", () => {
  it("stays silent for messages already there when the game opens", () => {
    expect(run([{ messages: [message("a", "1"), message("b", "1")], now: 0 }])).toEqual([false]);
  });

  it("clicks for someone else's new message, never for your own", () => {
    expect(
      run([
        { messages: [], now: 0 },
        { messages: [message("a", "0")], now: 1000 },
        { messages: [message("a", "0"), message("b", "1")], now: 2000 }
      ])
    ).toEqual([false, false, true]);
  });

  it("makes one click for a quick run of messages", () => {
    const a = message("a", "1");
    const b = message("b", "1");
    const c = message("c", "1");
    expect(
      run([
        { messages: [], now: 0 },
        { messages: [a], now: 1000 },
        { messages: [a, b], now: 1000 + CHAT_CUE_QUIET_MS - 1 },
        { messages: [a, b, c], now: 1000 + CHAT_CUE_QUIET_MS }
      ])
    ).toEqual([false, true, false, true]);
  });

  it("clicks for every message when watching without a seat", () => {
    expect(
      run(
        [
          { messages: [], now: 0 },
          { messages: [message("a", "0")], now: 1000 }
        ],
        null
      )
    ).toEqual([false, true]);
  });
});

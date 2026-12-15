import { describe, expect, it } from "vitest";
import { moderateChat } from "../chatModeration.js";
import { normalizeUsername } from "../../server/accounts/normalizeUsername.js";

describe("chat language", () => {
  it.each([
    "ffs wtf oh shit that's bullshit you bastard 😂",
    "Scunthorpe, Dickens, Nigeria, Niger, vinegar, snigger, bigger",
    "If 5 hits I'll rob you. Can I get 1 wood for 1 ore?",
    "Did it go ok?", "I'll go. OK?", "5 pic", "wet back",
    "Another knight?! 🤦🏽‍♂️", "Fuchsia", "f u", "Class of 2026",
  ])("leaves ordinary text intact", text => expect(moderateChat(text)).toBe(text));

  it.each([
    ["fuck", "****"], ["this is fucked", "this is ****ed"],
    ["FUCKING hell, you cunt!", "****ING hell, you ****!"],
    ["motherfuckers, fucks and cunts", "mother****ers, ****s and ****s"],
    ["Scunthorpe. Fuck me, nice move", "Scunthorpe. **** me, nice move"],
  ])("masks just the strong swear and preserves the rest", (text, expected) => {
    expect(moderateChat(text)).toBe(expected);
    expect(moderateChat(expected)).toBe(expected);
  });

  it.each([
    "nigger", "N1GG3R", "nigga", "n.i.g.g.e.r", "n i g g e r",
    "nig\u200bger", "ＮＩＧＧＥＲ", "nigggerrr", "f4gg0t", "k1ke", "p@ki",
  ])("refuses an explicit slur or a simple disguise", word => {
    expect(moderateChat(`fuck, you ${word}!`)).toBeNull();
  });

  it("also disallows severe slurs in a chosen name", () => {
    expect(() => normalizeUsername("N1gg3r_42")).toThrow("Choose another username");
    expect(normalizeUsername("Scunthorpe")).toBe("Scunthorpe");
  });
});

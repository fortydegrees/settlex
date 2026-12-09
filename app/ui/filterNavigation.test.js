import { beforeEach, describe, expect, it } from "vitest";
import { beginFilterNavigation, discardUnrelatedFilterNavigation, finishFilterNavigation, recoverFilterNavigation, takeFilterRecoveryNotice } from "./filterNavigation";

describe("route filter recovery", () => {
  beforeEach(() => finishFilterNavigation());

  it("returns to the last rendered results when the latest navigation fails", () => {
    beginFilterNavigation("/games", "/games?opponents=people");
    beginFilterNavigation("/games", "/games?opponents=bots");
    expect(recoverFilterNavigation("/games?opponents=people")).toBeNull();
    expect(recoverFilterNavigation("/games?opponents=bots")).toBe("/games");
    expect(recoverFilterNavigation("/games?opponents=bots")).toBeNull();
    expect(takeFilterRecoveryNotice("/games")).toBe(true);
    expect(takeFilterRecoveryNotice("/games")).toBe(false);
  });

  it("keeps a newer selection when an older navigation completes", () => {
    beginFilterNavigation("/board", "/board?view=around");
    beginFilterNavigation("/board", "/board?view=other");
    finishFilterNavigation("/board?view=around");
    expect(recoverFilterNavigation("/board?view=other")).toBe("/board");
  });

  it("does not redirect in a loop if the user reversed to the original URL", () => {
    beginFilterNavigation("/board", "/board");
    expect(recoverFilterNavigation("/board")).toBeNull();
  });

  it("discards recovery when the user navigates to another page during a filter change", () => {
    beginFilterNavigation("/board", "/board?view=around");
    discardUnrelatedFilterNavigation("/account");
    expect(recoverFilterNavigation("/board?view=around")).toBeNull();
  });

  it("forgets successful navigations so an unrelated later page error stays on its own route", () => {
    beginFilterNavigation("/board", "/board?view=around");
    finishFilterNavigation("/board?view=around");
    expect(recoverFilterNavigation("/board?view=around")).toBeNull();
  });
});

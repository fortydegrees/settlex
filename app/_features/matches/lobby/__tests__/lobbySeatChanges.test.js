import { describe, expect, it, vi } from "vitest";
import * as seatChanges from "../lobbySeatChanges";

function room(own = {}, extra = {}) {
  return { id: "room123", settingsKey: "duel", status: "open", viewer: { seated: true, isHost: false },
    seats: [{ isYou: true, seatKey: "visit1", isHost: false, ready: false, color: "royal", editVersion: 0, ...own },
      { isYou: false, isHost: true, color: "red" }], ...extra };
}
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
function setup(options = {}) {
  let confirmed = room();
  let preview = confirmed;
  const write = options.write ?? vi.fn();
  const read = options.read ?? vi.fn();
  const onError = vi.fn();
  const controller = seatChanges.createLobbySeatChanges({
    lobby: confirmed, write, read, active: options.active ?? (() => true), onError,
    onConfirm(lobby) { confirmed = lobby; },
    onPreview(intents) { preview = seatChanges.previewLobbySeat(confirmed, intents); },
  });
  return { ...controller, write, read, onError, visible: () => preview.seats[0], snapshot: () => confirmed };
}
describe("own seat choices", () => {
  it.each([
    ["ready", false, true], ["color", "royal", "green"],
  ])("keeps a %s reversal visible through a lost reply after commit", async (field, old, next) => {
    const first = deferred();
    const committed = room({ [field]: next, editVersion: 1 });
    const write = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValueOnce(room({ editVersion: 2 }));
    const c = setup({ write, read: vi.fn().mockResolvedValue(committed) });
    c.select({ [field]: next });
    const run = c.flush();
    expect(c.visible()[field]).toBe(next);
    c.select({ [field]: old });
    expect(c.visible()[field]).toBe(old);
    first.reject(new Error("Connection lost"));
    await run;
    expect(write.mock.calls.map(([body]) => [body[field], body.editVersion])).toEqual([[next, 0], [old, 1]]);
    expect(c.visible()[field]).toBe(old);
    expect(c.onError).not.toHaveBeenCalled();
  });

  it("fences a lost first request even when the read still shows the desired value", async () => {
    const first = deferred();
    const write = vi.fn().mockReturnValueOnce(first.promise)
      .mockRejectedValueOnce(Object.assign(new Error("Changed"), { code: "SEAT_CHANGED", status: 409 }))
      .mockResolvedValueOnce(room({ editVersion: 2 }));
    const read = vi.fn().mockResolvedValueOnce(room()).mockResolvedValueOnce(room({ ready: true, editVersion: 1 }));
    const c = setup({ write, read });
    c.select({ ready: true });
    const run = c.flush();
    c.select({ ready: false });
    first.reject(new Error("Timed out"));
    await run;
    expect(write.mock.calls.map(([body]) => [body.ready, body.editVersion])).toEqual([[true, 0], [false, 0], [false, 1]]);
    expect(c.visible().ready).toBe(false);
    expect(c.onError).not.toHaveBeenCalled();
  });

  it("independently previews Ready and a colour while one write is pending", async () => {
    const first = deferred();
    const write = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValueOnce(room({ ready: true, color: "green", editVersion: 2 }));
    const c = setup({ write });
    c.select({ ready: true });
    const run = c.flush();
    c.select({ color: "green" });
    expect(c.visible()).toMatchObject({ ready: true, color: "green" });
    first.resolve(room({ ready: true, editVersion: 1 }));
    await run;
    expect(c.visible()).toMatchObject({ ready: true, color: "green" });
    expect(write.mock.calls[1][0]).toMatchObject({ color: "green", editVersion: 1, seatKey: "visit1", isHost: false });
  });

  it("confirms a lost write that applied and bounds retries of one that did not", async () => {
    const c = setup({ write: vi.fn().mockRejectedValue(new Error("Offline")),
      read: vi.fn().mockResolvedValueOnce(room({ ready: true, editVersion: 1 })).mockResolvedValue(room({ ready: true, editVersion: 1 })) });
    c.select({ ready: true });
    await c.flush();
    expect(c.write).toHaveBeenCalledTimes(1);
    expect(c.onError).not.toHaveBeenCalled();
    c.select({ color: "green" });
    await c.flush();
    expect(c.write).toHaveBeenCalledTimes(3);
    expect(c.visible()).toMatchObject({ ready: true, color: "royal" });
    expect(c.onError).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["different seat", room({ seatKey: "visit2" })],
    ["different rules", room({}, { settingsKey: "standard" })],
    ["host handover", room({ isHost: true }, { viewer: { seated: true, isHost: true } })],
    ["start", room({}, { starting: true })],
    ["colour now taken", { ...room(), seats: [room().seats[0], { isYou: false, color: "green" }] }],
  ])("drops a colour intent after %s", async (_, next) => {
    const c = setup({ write: vi.fn().mockRejectedValue(new Error("Network error")), read: vi.fn().mockResolvedValue(next) });
    c.select({ color: "green" });
    await c.flush();
    expect(c.write).toHaveBeenCalledTimes(1);
    expect(c.visible().color).toBe("royal");
  });

  it("preserves a newer colour choice after a definite rejection", async () => {
    const first = deferred();
    const write = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValueOnce(room({ color: "green", editVersion: 1 }));
    const c = setup({ write, read: vi.fn().mockResolvedValue(room()) });
    c.select({ color: "brown" });
    const run = c.flush();
    c.select({ color: "green" });
    first.reject(Object.assign(new Error("Taken"), { status: 409, code: "COLOR_TAKEN" }));
    await run;
    expect(c.visible().color).toBe("green");
    expect(c.onError).not.toHaveBeenCalled();
  });

  it("keeps a newer colour committed by another tab when an ambiguous write is reconciled", async () => {
    const c = setup({ write: vi.fn().mockRejectedValue(new Error("Lost reply")),
      read: vi.fn().mockResolvedValue(room({ color: "white", editVersion: 2 })) });
    c.select({ color: "green" });
    await c.flush();
    expect(c.write).toHaveBeenCalledTimes(1);
    expect(c.visible().color).toBe("white");
    expect(c.onError).toHaveBeenCalledOnce();
  });

  it("does not retarget a click rendered for a previous visit", async () => {
    const c = setup({ write: vi.fn().mockResolvedValueOnce(room({ seatKey: "visit2", editVersion: 1 })) });
    c.select({ ready: true });
    await c.flush();
    expect(c.select({ color: "green" }, room())).toBe(false);
    expect(c.write).toHaveBeenCalledTimes(1);
  });

  it("stops reconciling a queued reversal on departure", async () => {
    const first = deferred();
    let active = true;
    const c = setup({ write: vi.fn().mockReturnValue(first.promise), active: () => active });
    c.select({ ready: true });
    const run = c.flush();
    c.select({ ready: false });
    active = false;
    first.reject(new Error("Lost"));
    await run;
    expect(c.write).toHaveBeenCalledTimes(1);
    expect(c.read).not.toHaveBeenCalled();
  });
});

import { expect, it } from "vitest";
import { readConfirmations, saveConfirmations } from "../confirmations";

const oneTap = { confirmPurchase: false, holdToEndTurn: false };

it("defaults to one tap and remembers both safeguards independently", () => {
  const data = new Map();
  const storage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  };
  expect(readConfirmations(storage)).toEqual(oneTap);
  for (const confirmPurchase of [true, false]) {
    for (const holdToEndTurn of [true, false]) {
      const choice = { confirmPurchase, holdToEndTurn };
      saveConfirmations(choice, storage);
      expect(readConfirmations(storage)).toEqual(choice);
    }
  }
});

it("tolerates blocked or unreadable browser storage", () => {
  const blocked = () => { throw new Error("Storage unavailable"); };
  expect(readConfirmations({ getItem: blocked })).toEqual(oneTap);
  expect(readConfirmations({ getItem: () => "invalid" })).toEqual(oneTap);
  expect(() => saveConfirmations(oneTap, { setItem: blocked })).not.toThrow();
});

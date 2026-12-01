import { describe, expect, it } from "vitest";
import { isSafePushEndpoint } from "../matchAlerts/pushEndpointSecurity.js";

describe("isSafePushEndpoint", () => {
  it("accepts an https push service endpoint", () => {
    expect(isSafePushEndpoint("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
  });

  it("rejects loopback names and addresses", () => {
    expect(isSafePushEndpoint("https://localhost/push")).toBe(false);
    expect(isSafePushEndpoint("https://foo.localhost/push")).toBe(false);
    expect(isSafePushEndpoint("https://127.0.0.1/push")).toBe(false);
  });

  it("rejects localhost written as a fully qualified name with a trailing dot", () => {
    expect(isSafePushEndpoint("https://localhost./push")).toBe(false);
    expect(isSafePushEndpoint("https://foo.localhost./push")).toBe(false);
  });
});

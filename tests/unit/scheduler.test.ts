import { describe, expect, it } from "vitest";
import { msUntilNext2amIst } from "../../scripts/scheduler";

// The daily scan runs at 02:00 India time (UTC+5:30) — D-35.
describe("msUntilNext2amIst", () => {
  it("01:00 IST → 1 hour to wait", () => {
    expect(msUntilNext2amIst(new Date("2026-12-19T19:30:00Z"))).toBe(3_600_000); // 19:30 UTC = 01:00 IST
  });
  it("just after 02:00 IST → wait until tomorrow (24 h minus 1 minute)", () => {
    expect(msUntilNext2amIst(new Date("2026-12-19T20:31:00Z"))).toBe(24 * 3_600_000 - 60_000); // 20:31 UTC = 02:01 IST
  });
  it("exactly 02:00 IST → the next day, never 0", () => {
    expect(msUntilNext2amIst(new Date("2026-12-19T20:30:00Z"))).toBe(24 * 3_600_000);
  });
});

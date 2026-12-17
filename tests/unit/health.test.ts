import { describe, expect, it } from "vitest";
import { getHealth } from "@/lib/health";

describe("getHealth", () => {
  it("reports ok with the service name and the given time", () => {
    const now = new Date("2026-12-17T00:00:00.000Z");
    expect(getHealth(now)).toEqual({
      status: "ok",
      service: "team-data-hub",
      time: "2026-12-17T00:00:00.000Z",
    });
  });
});

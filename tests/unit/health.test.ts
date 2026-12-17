import { describe, expect, it } from "vitest";
import { getHealth } from "@/lib/health";

describe("getHealth", () => {
  const now = new Date("2026-12-17T00:00:00.000Z");

  it("is ok when the database is up", () => {
    expect(getHealth(true, now)).toEqual({
      status: "ok",
      service: "team-data-hub",
      database: "up",
      time: "2026-12-17T00:00:00.000Z",
    });
  });

  it("is degraded when the database is down", () => {
    expect(getHealth(false, now)).toMatchObject({ status: "degraded", database: "down" });
  });
});

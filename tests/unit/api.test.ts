import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

// Presentation layer (R-05): the shared HTTP wrapper turns every outcome into the right status and body,
// independently of any service or database. Sign-in is replaced by a stub.
const currentUser = vi.fn();
vi.mock("@/lib/auth", () => ({ currentUser: () => currentUser() }));

const { apiRoute, idParam } = await import("@/lib/api");
const { HttpError } = await import("@/services/errors");
const { RateLimited } = await import("@/pipeline/scanRepo");
const { timeAgo } = await import("@/components/ui");

const user = { id: 1, role: "member", orgId: 1, teamId: 1, name: "T", email: "t@example.com" };
const call = async (handler: Parameters<typeof apiRoute>[0], status?: number) => {
  const res = await apiRoute(handler, { status })(new Request("http://localhost/api/x"));
  return { status: res.status, body: await res.json(), retryAfter: res.headers.get("Retry-After") };
};

describe("apiRoute — the HTTP wrapper every API route uses", () => {
  it("401 when nobody is signed in, and the handler never runs", async () => {
    currentUser.mockResolvedValue(null);
    const handler = vi.fn();
    expect(await call(handler)).toMatchObject({ status: 401, body: { error: "Sign in first" } });
    expect(handler).not.toHaveBeenCalled();
  });

  it("200 (or the given status) with the handler's result", async () => {
    currentUser.mockResolvedValue(user);
    expect(await call(async () => ({ hello: "world" }))).toMatchObject({ status: 200, body: { hello: "world" } });
    expect((await call(async () => ({ id: 5 }), 201)).status).toBe(201);
  });

  it.each([400, 403, 404, 409] as const)("service error %i keeps its status and message", async (status) => {
    currentUser.mockResolvedValue(user);
    expect(await call(async () => { throw new HttpError(status, "nope"); })).toMatchObject({ status, body: { error: "nope" } });
  });

  it("invalid input (zod) → 400 listing what was wrong", async () => {
    currentUser.mockResolvedValue(user);
    const r = await call(async () => z.object({ userId: z.number() }).parse({ userId: "x" }));
    expect(r.status).toBe(400);
    expect(r.body.issues[0]).toMatch(/^userId:/);
  });

  it("rate limited → 429 with Retry-After", async () => {
    currentUser.mockResolvedValue(user);
    expect(await call(async () => { throw new RateLimited(42); })).toMatchObject({ status: 429, retryAfter: "42" });
  });

  it("an unexpected crash → 500 with a reference id, never the internal message", async () => {
    currentUser.mockResolvedValue(user);
    const r = await call(async () => { throw new Error("password=hunter2 leaked in a stack"); });
    expect(r.status).toBe(500);
    expect(r.body.error).toMatch(/^Something went wrong \(ref: [0-9a-f-]{36}\)$/);
    expect(JSON.stringify(r.body)).not.toContain("hunter2");
  });
});

describe("idParam — route ids", () => {
  it("accepts positive integers and turns anything else into 404", async () => {
    expect(await idParam(Promise.resolve({ id: "12" }))).toBe(12);
    for (const bad of ["0", "-1", "1.5", "abc", "1;DROP TABLE"]) {
      await expect(idParam(Promise.resolve({ id: bad }))).rejects.toMatchObject({ status: 404 });
    }
  });
});

describe("timeAgo — relative times on screens", () => {
  it("reads naturally", () => {
    expect(timeAgo(null)).toBe("Never");
    expect(timeAgo(new Date(Date.now() - 5_000))).toBe("Just now");
    expect(timeAgo(new Date(Date.now() - 3 * 3_600_000))).toBe("3 hours ago");
    expect(timeAgo(new Date(Date.now() - 24 * 3_600_000))).toBe("1 day ago");
  });
});

import { randomUUID } from "node:crypto";
import { ZodError } from "zod";
import { currentUser } from "@/lib/auth";
import type { SessionUser } from "@/lib/signin";
import { log } from "@/lib/log";
import { RateLimited } from "@/pipeline/scanRepo";
import { HttpError } from "@/services/errors";

// The thin HTTP layer shared by every API route (architecture.md §1.2): sign-in check, error → status,
// one JSON log line per request (R-25). No business rules live here — those are in src/services.

type Handler = (user: SessionUser, request: Request) => Promise<unknown>;

export function apiRoute(handler: Handler, options: { status?: number } = {}) {
  return async (request: Request): Promise<Response> => {
    const requestId = randomUUID();
    const started = Date.now();
    const route = new URL(request.url).pathname;
    let user: SessionUser | null = null;
    let status = 500;
    try {
      user = await currentUser();
      if (!user) throw new HttpError(401, "Sign in first");
      const body = await handler(user, request);
      status = options.status ?? 200;
      return Response.json(body ?? { ok: true }, { status });
    } catch (err) {
      if (err instanceof HttpError) {
        status = err.status;
        return Response.json({ error: err.message }, { status });
      }
      if (err instanceof ZodError) {
        status = 400;
        return Response.json({ error: "Invalid input", issues: err.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`) }, { status });
      }
      if (err instanceof RateLimited) {
        status = 429;
        return Response.json({ error: err.message }, { status, headers: { "Retry-After": String(err.retryAfterSeconds) } });
      }
      log.error({ request_id: requestId, route, error: (err as Error).message }, "unhandled error");
      return Response.json({ error: `Something went wrong (ref: ${requestId})` }, { status: 500 }); // ref matches the log line
    } finally {
      log.info({ request_id: requestId, user_id: user?.id, role: user?.role, method: request.method, route, status, duration_ms: Date.now() - started }, "request");
    }
  };
}

// Reads a numeric id from a dynamic route segment; anything else is a 404, not a crash.
export async function idParam(params: Promise<{ id: string }>): Promise<number> {
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(404, "Not found");
  return n;
}

export const query = (request: Request) => Object.fromEntries(new URL(request.url).searchParams);
export const jsonBody = async (request: Request): Promise<unknown> => {
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, "Body must be JSON");
  }
};

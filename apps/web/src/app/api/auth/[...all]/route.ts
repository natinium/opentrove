/**
 * Better Auth catch-all route handler (`/api/auth/*`).
 *
 * `getAuth().handler(request)` is invoked per request so the auth instance
 * (and its database pool) is never constructed during `next build`.
 */
import type { NextRequest } from "next/server";
import { getAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

async function handle(request: NextRequest): Promise<Response> {
  return getAuth().handler(request);
}

export { handle as DELETE, handle as GET, handle as PATCH, handle as POST, handle as PUT };

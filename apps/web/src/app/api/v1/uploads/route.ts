/**
 * `/api/v1/uploads`
 *
 * DELETE — remove an uploaded blob by its canonical URL. Actors may only
 * delete blobs under their own `listings/<userId>/` prefix; staff may
 * delete any. With `BLOB_READ_WRITE_TOKEN` unset (local dev / tests) the
 * in-memory provider accepts `memory://` URLs instead.
 */
import { OpenTroveError } from "@opentrove/core";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";
import { uploadDeleteBodySchema } from "@/lib/api/schemas";

export const dynamic = "force-dynamic";

export const DELETE = apiRoute(
  {
    auth: "required",
    permission: "uploads:delete",
    rateLimit: { limit: 20, windowMs: 60_000 },
    body: uploadDeleteBodySchema,
  },
  async (ctx) => {
    const actor = ctx.actor;
    if (!actor) throw OpenTroveError.unauthorized();
    const url = ctx.body.url;

    const isStaff = actor.role === "admin" || actor.role === "moderator";
    const ownsPrefix =
      url.includes(`/listings/${actor.userId}/`) ||
      url.startsWith(`memory://opentrove/listings/${actor.userId}/`);
    if (!isStaff && !ownsPrefix) {
      throw OpenTroveError.forbidden("You can only delete your own uploads");
    }

    await ctx.opentrove.storage.delete({ key: url });
    return ok({ deleted: true, url });
  },
);

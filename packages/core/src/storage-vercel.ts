/**
 * Vercel Blob implementation of the `StorageProvider` contract
 * (`@vercel/blob` v2 control-plane API).
 *
 * - `upload()` uses the server-side `put()` (public reads).
 * - `createClientToken()` issues a short-lived scoped delegation token via
 *   `issueSignedToken()` with `operations: ["put"]`, constrained to the
 *   MIME allowlist and size cap — the browser then uploads directly with
 *   `presignUrl()` / `@vercel/blob/client` without touching the RW token.
 * - `delete()` removes blobs by canonical URL.
 *
 * Requires `BLOB_READ_WRITE_TOKEN`; when it is absent the OpenTrove
 * instance falls back to the in-memory dev provider instead
 * (see `apps/web/src/lib/opentrove.ts`).
 */
import { del, issueSignedToken, put } from "@vercel/blob";
import type {
  StorageClientTokenInput,
  StorageClientTokenResult,
  StorageDeleteInput,
  StorageProvider,
  StorageUploadInput,
  StorageUploadResult,
} from "./storage";

export class VercelBlobStorage implements StorageProvider {
  /** Blob store RW token; defaults to the standard env var. */
  constructor(private readonly token: string = process.env.BLOB_READ_WRITE_TOKEN ?? "") {
    if (!this.token) {
      throw new Error("VercelBlobStorage requires BLOB_READ_WRITE_TOKEN");
    }
  }

  async upload(input: StorageUploadInput): Promise<StorageUploadResult> {
    // `put()` accepts string | Blob | Buffer | streams; normalize typed arrays.
    const data =
      typeof input.data === "string" || input.data instanceof Blob
        ? input.data
        : Buffer.from(input.data);
    const { url } = await put(input.key, data, {
      access: "public",
      token: this.token,
      ...(input.contentType ? { contentType: input.contentType } : {}),
    });
    // Blob URLs are the canonical delete handle (see `delete`).
    return { url, key: url };
  }

  async createClientToken(input: StorageClientTokenInput): Promise<StorageClientTokenResult> {
    const pathname = input.keyPrefix ? `${input.keyPrefix.replace(/^\/+|\/+$/g, "")}/*` : "*/*";
    const issued = await issueSignedToken({
      token: this.token,
      pathname,
      operations: ["put"],
      ...(input.allowedContentTypes ? { allowedContentTypes: input.allowedContentTypes } : {}),
      ...(input.maximumSizeInBytes ? { maximumSizeInBytes: input.maximumSizeInBytes } : {}),
      validUntil: (input.expiresAt ?? new Date(Date.now() + 60 * 60 * 1000)).getTime(),
    });
    return { token: issued.delegationToken };
  }

  async delete(input: StorageDeleteInput): Promise<void> {
    await del(input.key, { token: this.token });
  }
}

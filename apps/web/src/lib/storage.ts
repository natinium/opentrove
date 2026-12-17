/**
 * Vercel Blob implementation of `@opentrove/core`'s `StorageProvider`
 * (Phase 3). Server-side uploads go through `put()`; browser direct
 * uploads use `createClientToken()`/`getUploadToken()` in tandem with the
 * `handleUpload()` route at `/api/v1/uploads/token`.
 *
 * Requires `BLOB_READ_WRITE_TOKEN`; when it is absent the OpenTrove
 * instance falls back to the in-memory dev provider instead.
 */
import type { StorageProvider } from "@opentrove/core";
import { del, getUploadToken, put } from "@vercel/blob";

export class VercelBlobStorage implements StorageProvider {
  /** Blob store RW token; defaults to the standard env var. */
  constructor(private readonly token: string = process.env.BLOB_READ_WRITE_TOKEN ?? "") {
    if (!this.token) {
      throw new Error("VercelBlobStorage requires BLOB_READ_WRITE_TOKEN");
    }
  }

  async upload(input: {
    key: string;
    data: Blob | Uint8Array | string;
    contentType?: string;
  }): Promise<{ url: string; key: string }> {
    const { url } = await put(input.key, input.data, {
      access: "public",
      token: this.token,
      ...(input.contentType ? { contentType: input.contentType } : {}),
    });
    // Keys double as canonical URLs so `delete()` needs no extra lookup.
    return { url, key: url };
  }

  async createClientToken(input: {
    keyPrefix?: string;
    expiresAt?: Date;
  }): Promise<{ token: string }> {
    const pathname = input.keyPrefix ? `${input.keyPrefix.replace(/^\/+|\/+$/g, "")}/*` : "*/*";
    const validUntil =
      input.expiresAt instanceof Date ? input.expiresAt : new Date(Date.now() + 60 * 60 * 1000);
    const result = await getUploadToken(pathname, {
      token: this.token,
      validUntil,
    });
    if (!result) {
      throw new Error("Vercel Blob returned no upload token (check BLOB_READ_WRITE_TOKEN)");
    }
    return { token: result.token };
  }

  async delete(input: { key: string }): Promise<void> {
    // `key` holds the canonical blob URL (see `upload`).
    await del(input.key, { token: this.token });
  }
}

/**
 * Storage provider contract for listing images and media. The default
 * in-memory provider keeps local dev and tests dependency-free; the
 * production Vercel Blob implementation lands in Phase 3/4 without
 * changing the interface.
 */
export interface StorageUploadInput {
  key: string;
  data: Blob | Uint8Array | string;
  contentType?: string;
}

export interface StorageUploadResult {
  url: string;
  key: string;
}

export interface StorageClientTokenInput {
  keyPrefix?: string;
  expiresAt?: Date;
  /** MIME allowlist enforced by the storage backend (client uploads). */
  allowedContentTypes?: string[];
  /** Upload size cap enforced by the storage backend, in bytes. */
  maximumSizeInBytes?: number;
}

export interface StorageClientTokenResult {
  token: string;
}

export interface StorageDeleteInput {
  key: string;
}

/** Storage abstraction consumed by `defineOpenTroveConfig`. */
export interface StorageProvider {
  upload(input: StorageUploadInput): Promise<StorageUploadResult>;
  createClientToken(input: StorageClientTokenInput): Promise<StorageClientTokenResult>;
  delete(input: StorageDeleteInput): Promise<void>;
}

/** Dev/test fallback: keeps uploads in memory and hands back blob URLs. */
export class InMemoryStorageProvider implements StorageProvider {
  private readonly store = new Map<string, { data: unknown; contentType?: string }>();

  async upload(input: StorageUploadInput): Promise<StorageUploadResult> {
    this.store.set(input.key, { data: input.data, contentType: input.contentType });
    return { url: `memory://opentrove/${input.key}`, key: input.key };
  }

  async createClientToken(input: StorageClientTokenInput): Promise<StorageClientTokenResult> {
    const token = `mem-token:${input.keyPrefix ?? "uploads"}:${Date.now().toString(36)}`;
    return { token };
  }

  async delete(input: StorageDeleteInput): Promise<void> {
    this.store.delete(input.key);
  }

  /** Test helper: inspect stored entries. */
  entries(): Array<[string, { data: unknown; contentType?: string }]> {
    return [...this.store.entries()];
  }
}

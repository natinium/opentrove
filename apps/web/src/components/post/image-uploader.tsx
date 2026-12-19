"use client";

import { put } from "@vercel/blob/client";
import { ImagePlus, Loader2, Star, X } from "lucide-react";
/**
 * Multi-image uploader for the Post Ad wizard.
 *
 * Real mode: requests a scoped token from `POST /api/v1/uploads/token`
 * and uploads DIRECTLY to Vercel Blob with `@vercel/blob/client` `put()`
 * (progress, reorder, remove).
 *
 * Local fallback (no `BLOB_READ_WRITE_TOKEN`): dropped files persist as
 * data URLs so the flow stays end-to-end, plus six quick sample preset
 * photos.
 */
import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { DraftImage } from "@/stores/draft-listing-store";

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
const MAX_BYTES = 4 * 1024 * 1024;
const MAX_IMAGES = 6;

/** SVG data-URL sample photos for local demo mode. */
function samplePhoto(label: string, from: string, to: string, glyph: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="640" height="480" fill="url(#g)"/><text x="320" y="240" font-size="120" text-anchor="middle" fill="rgba(255,255,255,0.85)">${glyph}</text><text x="320" y="430" font-family="monospace" font-size="28" text-anchor="middle" fill="rgba(255,255,255,0.9)">${label}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export const SAMPLE_PHOTOS: DraftImage[] = [
  { url: samplePhoto("MacBook Pro", "#010094", "#4F46E5", "⌘"), altText: "Sample MacBook photo" },
  { url: samplePhoto("911 Carrera", "#261598", "#7548D2", "◉"), altText: "Sample car photo" },
  { url: samplePhoto("A7 III", "#080523", "#4F46E5", "▣"), altText: "Sample camera photo" },
  { url: samplePhoto("Submariner", "#1A1652", "#8B93F8", "◷"), altText: "Sample watch photo" },
  { url: samplePhoto("Lounge Sofa", "#000008", "#261598", "⌂"), altText: "Sample furniture photo" },
  { url: samplePhoto("Bole Studio", "#4F46E5", "#7548D2", "▲"), altText: "Sample apartment photo" },
];

interface UploadState {
  uploading: boolean;
  progress: number;
}

export function ImageUploader({
  images,
  onAdd,
  onRemove,
  onReorder,
}: Readonly<{
  images: DraftImage[];
  onAdd: (images: DraftImage[]) => void;
  onRemove: (url: string) => void;
  onReorder: (url: string, direction: -1 | 1) => void;
}>) {
  const [state, setState] = useState<UploadState>({ uploading: false, progress: 0 });
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const remaining = MAX_IMAGES - images.length;

  const uploadFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      if (remaining <= 0) {
        toast.error(`Maximum of ${MAX_IMAGES} images per listing`);
        return;
      }
      const accepted: DraftImage[] = [];
      for (const file of files.slice(0, remaining)) {
        if (!(ALLOWED_TYPES as readonly string[]).includes(file.type)) {
          toast.error(`${file.name}: only JPEG, PNG, and WebP are allowed`);
          continue;
        }
        if (file.size > MAX_BYTES) {
          toast.error(`${file.name}: over the 4 MB limit`);
          continue;
        }
        try {
          setState({ uploading: true, progress: 0 });
          // Ask our API for a scoped, short-lived upload token.
          const tokenResponse = await fetch("/api/v1/uploads/token", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ contentType: file.type, sizeBytes: file.size }),
          });
          if (!tokenResponse.ok) {
            const body = (await tokenResponse.json().catch(() => null)) as {
              error?: { message?: string };
            } | null;
            throw new Error(
              body?.error?.message ?? `Token endpoint returned ${tokenResponse.status}`,
            );
          }
          const body = (await tokenResponse.json()) as {
            data?: { token?: string; keyPrefix?: string };
          };
          const uploadToken = body.data?.token;
          const prefix = body.data?.keyPrefix;
          if (!uploadToken || !prefix) {
            throw new Error("Upload token response was malformed");
          }

          if (uploadToken.startsWith("mem-token:")) {
            // Local fallback storage: keep the image end-to-end as a data URL.
            accepted.push(await fileToDataUrl(file));
            continue;
          }

          const key = `${prefix}${Date.now().toString(36)}-${file.name.replace(/[^a-z0-9.\-_]/gi, "-")}`;
          const blob = await put(key, file, {
            access: "public",
            token: uploadToken,
            contentType: file.type,
            onUploadProgress: (event) => setState({ uploading: true, progress: event.percentage }),
          });
          accepted.push({ url: blob.url, altText: file.name });
        } catch (error) {
          toast.error(
            error instanceof Error && error.message
              ? error.message
              : "Upload failed. Please try again.",
          );
        }
      }
      if (accepted.length > 0) onAdd(accepted);
      setState({ uploading: false, progress: 0 });
    },
    [onAdd, remaining],
  );

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        aria-label="Upload listing images"
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-8 text-center transition-colors",
          dragOver ? "border-primary bg-primary/5" : "border-border hover:border-primary/50",
        )}
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragOver(false);
          void uploadFiles(Array.from(event.dataTransfer.files));
        }}
      >
        <ImagePlus aria-hidden="true" className="size-6 text-muted-foreground" />
        <p className="text-sm font-medium">Drag &amp; drop photos here</p>
        <p className="text-xs text-muted-foreground">
          or click to browse — JPEG, PNG, WebP up to 4 MB each ({images.length}/{MAX_IMAGES})
        </p>
        {state.uploading ? (
          <div className="flex w-full max-w-56 items-center gap-2">
            <Loader2 aria-hidden="true" className="size-3.5 animate-spin text-primary" />
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${state.progress}%` }}
              />
            </div>
            <span className="font-mono text-[10px] text-muted-foreground">
              {Math.round(state.progress)}%
            </span>
          </div>
        ) : null}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={(event) => {
          void uploadFiles(Array.from(event.target.files ?? []));
          event.target.value = "";
        }}
      />

      {images.length > 0 ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {images.map((image, index) => (
            <div
              key={image.url}
              className="group relative aspect-square overflow-hidden rounded-lg border border-border"
            >
              {/* biome-ignore lint/performance/noImgElement: blob/data URLs at fluid card sizes */}
              <img
                src={image.url}
                alt={image.altText ?? ""}
                className="h-full w-full object-cover"
              />
              <button
                type="button"
                aria-label={`Remove image ${index + 1}`}
                onClick={() => onRemove(image.url)}
                className="absolute top-1 right-1 rounded-full bg-black/60 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100"
              >
                <X aria-hidden="true" className="size-3" />
              </button>
              <div className="absolute bottom-1 left-1 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                <button
                  type="button"
                  aria-label="Move image left"
                  onClick={() => onReorder(image.url, -1)}
                  className="rounded bg-black/60 px-1 text-xs text-white"
                >
                  ←
                </button>
                <button
                  type="button"
                  aria-label="Move image right"
                  onClick={() => onReorder(image.url, 1)}
                  className="rounded bg-black/60 px-1 text-xs text-white"
                >
                  →
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {/* Quick sample presets */}
      <div>
        <p className="mb-1.5 flex items-center gap-1 text-[11px] text-muted-foreground">
          <Star aria-hidden="true" className="size-3" />
          Quick sample photos (local demo mode)
        </p>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {SAMPLE_PHOTOS.map((sample) => (
            <button
              key={sample.url}
              type="button"
              aria-label={`Add sample photo ${sample.altText}`}
              onClick={() => {
                if (remaining <= 0) {
                  toast.error(`Maximum of ${MAX_IMAGES} images per listing`);
                  return;
                }
                onAdd([sample]);
              }}
              className="size-16 shrink-0 overflow-hidden rounded-lg border border-border transition-colors hover:border-primary"
            >
              {/* biome-ignore lint/performance/noImgElement: inline SVG data URLs */}
              <img
                src={sample.url}
                alt={sample.altText ?? ""}
                className="h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function fileToDataUrl(file: File): Promise<DraftImage> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ url: String(reader.result), altText: file.name });
    reader.onerror = () => reject(new Error("Could not read the file"));
    reader.readAsDataURL(file);
  });
}

export function UploaderSkeleton() {
  return <Skeleton className="h-48 w-full rounded-xl" />;
}

import { createGetUrl } from "fumadocs-core/source";

/** App name shown across the docs portal. */
export const appName = "opentrove";

/** Base route of the docs portal inside the app. */
export const docsRoute = "/docs";

/** Route of OpenGraph image generation (Phase 7). */
export const docsImageRoute = "/og/docs";

/** GitHub repository backing this documentation. */
export const gitConfig = {
  user: "natinium",
  repo: "opentrove",
  branch: "main",
};

const getImageUrl = createGetUrl(docsRoute);

export function getPageImageUrl(page: { slugs: string[]; locale?: string }) {
  const segments = [...page.slugs, "image.png"];
  return { segments, url: getImageUrl(segments, page.locale) };
}

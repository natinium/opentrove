/**
 * Smoke-test bootstrap: loads the Fumadocs source through the official
 * `fumadocs-mdx/node` loader (the supported way to run the defineDocs macro
 * outside the Next.js bundler, e.g. in scripts and tests) and prints the
 * discovered pages as JSON.
 *
 * Must be executed with the docs app directory as the working directory.
 */
import { register } from "fumadocs-mdx/node";

register();

const { source } = await import("../lib/source.ts");

const pages = source.getPages().map((page) => ({
  url: page.url,
  title: page.data.title,
  description: page.data.description,
}));

console.log(JSON.stringify(pages));

"use client";

import { createOpenAPIPage } from "fumadocs-openapi/ui";

/**
 * Interactive OpenAPI page renderer for the generated API reference pages.
 *
 * `createOpenAPIPage()` binds the Fumadocs OpenAPI renderer (request/response
 * schemas, parameters, code samples, and the "try it out" playground) so the
 * generated MDX files can drop `<OpenAPIPage />` straight into their layout.
 * The module is client-side: the renderer holds playground state and must be
 * instantiated inside the browser bundle.
 */
export const OpenAPIPage = createOpenAPIPage();

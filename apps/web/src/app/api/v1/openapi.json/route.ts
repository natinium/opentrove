/**
 * `GET /api/v1/openapi.json` — the OpenAPI 3.1 contract for REST API v1,
 * generated from the same Zod schemas the routes validate with. Served
 * raw (no envelope) so standard OpenAPI tooling can consume it directly.
 */
import { NextResponse } from "next/server";
import { getOpenApiDocument } from "@/lib/api/openapi";

export const dynamic = "force-dynamic";

export const GET = (): NextResponse => NextResponse.json(getOpenApiDocument());

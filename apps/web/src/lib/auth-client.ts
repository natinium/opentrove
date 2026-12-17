"use client";

/**
 * Better Auth browser client for OpenTrove.
 *
 * Mirrors the server plugin set (admin, phone number, API key) and infers
 * the marketplace additional fields (`handle`, `locationCity`, KYC …) from
 * the server instance so every call stays fully typed.
 */
import { apiKeyClient } from "@better-auth/api-key/client";
import { createAuthClient } from "better-auth/client";
import { adminClient, inferAdditionalFields, phoneNumberClient } from "better-auth/client/plugins";
import type { AuthInstance } from "./auth";

export const authClient = createAuthClient({
  plugins: [
    inferAdditionalFields<AuthInstance>(),
    adminClient(),
    phoneNumberClient(),
    apiKeyClient(),
  ],
});

/**
 * The OpenTrove plugin contract: declarative registration with typed
 * lifecycle hooks, HTTP endpoint descriptors, and MCP tool definitions.
 */

import type {
  Category,
  CategoryAttributeDef,
  Listing,
  ListingCondition,
  ModerationMode,
  OpenTroveDatabase,
  Report,
  Transaction,
  User,
} from "@opentrove/db";
import type { z } from "zod";
import type { OpenTroveErrorCode } from "../errors";

// ---------------------------------------------------------------------------
// Hook contexts
// ---------------------------------------------------------------------------

/** Resolved snapshot of the platform governance singleton. */
export interface PlatformSettingsContext {
  moderationMode: ModerationMode;
  autoApproveVerified: boolean;
  priceAnomalyGuard: boolean;
  requirePhoneVerify: boolean;
  maxImagesPerListing: number;
  listingExpiryDays: number;
  defaultCurrency: string;
  supportedCurrencies: string[];
}

export interface SellerContext {
  id: string;
  handle: string;
  name: string;
  kycStatus: User["kycStatus"];
  trustScore: number;
  banned: boolean;
  role: string;
}

export interface CategoryContext {
  id: string;
  slug: string;
  name: string;
  featuredFeeCents: number;
  attributeSchema: CategoryAttributeDef[];
}

/** Input payload handed to `beforeListingCreate` hooks. */
export interface ListingHookContext {
  db: OpenTroveDatabase;
  input: {
    title: string;
    description: string;
    priceCents: number | null;
    currency: string;
    categoryId: string;
    locationId?: string | null;
    condition: ListingCondition;
    isNegotiable?: boolean;
    priceSuffix?: string;
    attributes?: Record<string, unknown>;
  };
  seller: SellerContext | null;
  category: CategoryContext | null;
  settings: PlatformSettingsContext | null;
}

/** Inserted listing handed to `afterListingCreate` hooks. */
export interface ListingAfterContext {
  db: OpenTroveDatabase;
  listing: Listing;
  seller: SellerContext | null;
  category: CategoryContext | null;
  settings: PlatformSettingsContext | null;
  /** Instance hook runners, so plugins can announce follow-up events. */
  hooks: HookRunners;
}

/** Proposed moderation decision before it is applied. */
export interface ModerationHookContext {
  db: OpenTroveDatabase;
  listing: Listing;
  decision: {
    action: "approve" | "reject" | "flag" | "pause";
    moderatorId: string | null;
    note?: string;
  };
  settings: PlatformSettingsContext | null;
}

/** Applied moderation decision. */
export interface ModerationAfterContext {
  db: OpenTroveDatabase;
  listing: Listing;
  decision: ModerationHookContext["decision"] & { applied: true };
  settings: PlatformSettingsContext | null;
}

/** A freshly created community report. */
export interface ReportHookContext {
  db: OpenTroveDatabase;
  report: Report;
  listing: Listing | null;
}

/** A paid featured boost (ledger row committed). */
export interface BoostHookContext {
  db: OpenTroveDatabase;
  listing: Listing;
  transaction: Transaction;
  tier: Listing["featuredTier"];
}

/** A KYC status transition (fired on admin verification). */
export interface KycAfterContext {
  db: OpenTroveDatabase;
  user: User;
  /** Previous KYC status (e.g. `pending`). */
  from: User["kycStatus"];
}

// ---------------------------------------------------------------------------
// Plugin mutations & lifecycle hooks
// ---------------------------------------------------------------------------

/** Fields a `beforeListingCreate` hook may patch or reject. */
export interface ListingHookMutation {
  patch?: {
    status?: Listing["status"];
    riskScore?: number;
    riskReasons?: string[];
    similarityFlag?: boolean;
    featured?: boolean;
    featuredTier?: Listing["featuredTier"];
    featuredUntil?: Date | null;
    expiresAt?: Date | null;
    rejectionReason?: string | null;
  };
  reject?: {
    code: OpenTroveErrorCode;
    message: string;
  };
}

export interface OpenTroveHooks {
  beforeListingCreate?: (ctx: ListingHookContext) => Promise<ListingHookMutation | undefined>;
  afterListingCreate?: (ctx: ListingAfterContext) => Promise<void>;
  beforeModerationDecision?: (ctx: ModerationHookContext) => Promise<void>;
  afterModerationDecision?: (ctx: ModerationAfterContext) => Promise<void>;
  onReportSubmitted?: (ctx: ReportHookContext) => Promise<void>;
  onBoostPaid?: (ctx: BoostHookContext) => Promise<void>;
  afterKycVerified?: (ctx: KycAfterContext) => Promise<void>;
}

// ---------------------------------------------------------------------------
// Plugin endpoints & MCP tools
// ---------------------------------------------------------------------------

/** Minimal context passed to a plugin endpoint handler. */
export interface PluginEndpointContext {
  db: OpenTroveDatabase;
  params: Record<string, string>;
  query: Record<string, string | string[] | undefined>;
  body?: unknown;
  /** Caller role; `adminOnly` endpoints reject non-admins. */
  role: "user" | "admin";
  actorId?: string | null;
  /** Access to the instance hook runners (e.g. `onBoostPaid`). */
  hooks: HookRunners;
}

export interface PluginEndpointResult {
  status: number;
  json: unknown;
}

export interface PluginEndpointDef {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** Path relative to the plugin, e.g. `/packages`. */
  path: string;
  summary?: string;
  /** Restrict this endpoint to admin sessions (default `false`). */
  adminOnly?: boolean;
  handler: (ctx: PluginEndpointContext) => Promise<PluginEndpointResult>;
}

/** Minimal context passed to an MCP tool handler. */
export interface McpToolContext {
  db: OpenTroveDatabase;
  role: "user" | "admin";
  actorId?: string | null;
}

export interface PluginMcpToolDef {
  /** Tool name, e.g. `publish_announcement`. */
  name: string;
  description: string;
  /** Roles allowed to invoke the tool. Defaults to both. */
  roles?: Array<"user" | "admin">;
  handler: (input: unknown, ctx: McpToolContext) => Promise<unknown>;
}

/** The declarative plugin contract (Better-Auth-inspired). */
export interface OpenTrovePlugin<TOptions = Record<string, unknown>> {
  /** Unique plugin id, e.g. `opentrove-trust-engine`. */
  id: string;
  /** Human-readable plugin name. */
  name: string;
  version: string;
  optionsSchema?: z.ZodType<TOptions>;
  hooks?: OpenTroveHooks;
  endpoints?: Record<string, PluginEndpointDef>;
  mcpTools?: PluginMcpToolDef[];
}

/** Registry entry for an initialized plugin. */
export interface RegisteredPlugin {
  plugin: OpenTrovePlugin;
  index: number;
}

/** Hook runners exposed on `OpenTroveInstance` and endpoint contexts. */
export interface HookRunners {
  beforeListingCreate(ctx: ListingHookContext): Promise<ListingHookMutation[]>;
  afterListingCreate(ctx: ListingAfterContext): Promise<void>;
  beforeModerationDecision(ctx: ModerationHookContext): Promise<void>;
  afterModerationDecision(ctx: ModerationAfterContext): Promise<void>;
  onReportSubmitted(ctx: ReportHookContext): Promise<void>;
  onBoostPaid(ctx: BoostHookContext): Promise<void>;
  afterKycVerified(ctx: KycAfterContext): Promise<void>;
}

export type { Category, Listing, Report, Transaction, User };

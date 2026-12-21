/**
 * Idempotent OpenTrove seed matching the Deep Nebula prototype dataset.
 *
 * Every row carries deterministic IDs (SHA-1-derived UUIDs) and natural
 * unique keys, so `seedOpenTrove(db)` can run any number of times via
 * `onConflictDoNothing` without producing duplicates.
 */
import { createHash, scryptSync } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import type { OpenTroveDatabase } from "./client";
import {
  account,
  announcements,
  auditLogs,
  type CategoryAttributeDef,
  categories,
  conversations,
  favorites,
  listingImages,
  listings,
  locations,
  messages,
  type NewListing,
  platformSettings,
  reports,
  transactions,
  user,
  userPreferences,
  type WebhookDelivery,
  webhookDeliveries,
  webhooks,
} from "./schema/index";

/**
 * Deterministic RFC 4122 v5-shaped UUID derived from a stable seed name.
 * Version ("5") and variant (8/9/a/b) nibbles are forced so strict UUID
 * validators (Zod `z.uuid()`, Better Auth, etc.) accept the ids.
 */
export function seedUuid(name: string): string {
  const hex = createHash("sha1").update(`opentrove:seed:${name}`).digest("hex");
  const version = "5";
  const variantChar = hex[16];
  const variant =
    variantChar === undefined ? "8" : "89ab".charAt(Number.parseInt(variantChar, 16) % 4);
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    version + hex.slice(13, 16),
    variant + hex.slice(17, 20),
    hex.slice(20, 32),
  ].join("-");
}

/** Deterministic webhook signing secret (dev/demo only). */
function seedWebhookSecret(publicId: string): string {
  return `whsec_${createHash("sha256").update(`opentrove:seed:webhook:${publicId}`).digest("base64url").slice(0, 36)}`;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const daysFromNow = (days: number): Date => new Date(Date.now() + days * DAY_MS);
const daysAgo = (days: number): Date => new Date(Date.now() - days * DAY_MS);
const hoursAgo = (hours: number): Date => new Date(Date.now() - hours * 60 * 60 * 1000);

// ---------------------------------------------------------------------------
// Category attribute schemas (the dynamic-forms contract)
// ---------------------------------------------------------------------------

const ELECTRONICS_ATTRS: CategoryAttributeDef[] = [
  { key: "brand", label: "Brand", type: "text", required: true, filterable: true },
  { key: "chip_cpu", label: "Chip / CPU", type: "text" },
  { key: "storage", label: "Storage", type: "text" },
  { key: "battery_health", label: "Battery Health", type: "text" },
  { key: "warranty", label: "Warranty", type: "text" },
];

const VEHICLES_ATTRS: CategoryAttributeDef[] = [
  {
    key: "year",
    label: "Year",
    type: "number",
    required: true,
    min: 1960,
    max: 2027,
    filterable: true,
  },
  { key: "mileage", label: "Mileage", type: "text", required: true },
  {
    key: "transmission",
    label: "Transmission",
    type: "select",
    options: ["Automatic", "Manual", "PDK"],
    filterable: true,
  },
  {
    key: "title_status",
    label: "Title Status",
    type: "select",
    options: ["Clean", "Salvage", "Rebuilt"],
    required: true,
  },
];

const REALESTATE_ATTRS: CategoryAttributeDef[] = [
  { key: "bedrooms", label: "Bedrooms", type: "number", filterable: true },
  { key: "bathrooms", label: "Bathrooms", type: "text" },
  { key: "area_sqft", label: "Area (sqft)", type: "number" },
  {
    key: "lease_term",
    label: "Lease Term",
    type: "select",
    options: ["Monthly", "6 Months", "12 Months", "Sale"],
    filterable: true,
  },
];

const CAMERAS_ATTRS: CategoryAttributeDef[] = [
  { key: "sensor", label: "Sensor", type: "text" },
  { key: "shutter_count", label: "Shutter Count", type: "number" },
  { key: "mount", label: "Mount", type: "text" },
];

const WATCHES_ATTRS: CategoryAttributeDef[] = [
  {
    key: "movement",
    label: "Movement",
    type: "select",
    options: ["Automatic", "Manual-Wind", "Quartz"],
    filterable: true,
  },
  { key: "case_mm", label: "Case (mm)", type: "number" },
  { key: "box_papers", label: "Box & Papers", type: "boolean" },
];

const FURNITURE_ATTRS: CategoryAttributeDef[] = [
  { key: "dimensions", label: "Dimensions", type: "text" },
  { key: "material", label: "Material", type: "text" },
  { key: "delivery_available", label: "Delivery Available", type: "boolean", filterable: true },
];

// ---------------------------------------------------------------------------
// Seed rows
// ---------------------------------------------------------------------------

const CATEGORY_SEED = [
  {
    id: seedUuid("category:electronics"),
    slug: "electronics",
    name: "Electronics",
    description: "Phones, laptops, audio, and gadgets with verified specs.",
    icon: "laptop",
    sortOrder: 1,
    featuredFeeCents: 900,
    attributeSchema: ELECTRONICS_ATTRS,
  },
  {
    id: seedUuid("category:vehicles"),
    slug: "vehicles",
    name: "Vehicles",
    description: "Cars, SUVs, and trucks with clean-title history.",
    icon: "car",
    sortOrder: 2,
    featuredFeeCents: 2900,
    attributeSchema: VEHICLES_ATTRS,
  },
  {
    id: seedUuid("category:realestate"),
    slug: "realestate",
    name: "Real Estate",
    description: "Apartments, studios, and homes for rent or sale.",
    icon: "building-2",
    sortOrder: 3,
    featuredFeeCents: 1900,
    attributeSchema: REALESTATE_ATTRS,
  },
  {
    id: seedUuid("category:cameras"),
    slug: "cameras",
    name: "Cameras",
    description: "Mirrorless bodies, lenses, and creator kits.",
    icon: "camera",
    sortOrder: 4,
    featuredFeeCents: 900,
    attributeSchema: CAMERAS_ATTRS,
  },
  {
    id: seedUuid("category:watches"),
    slug: "watches",
    name: "Watches",
    description: "Luxury and everyday timepieces with box and papers.",
    icon: "watch",
    sortOrder: 5,
    featuredFeeCents: 900,
    attributeSchema: WATCHES_ATTRS,
  },
  {
    id: seedUuid("category:furniture"),
    slug: "furniture",
    name: "Furniture",
    description: "Design, mid-century, and everyday furniture finds.",
    icon: "armchair",
    sortOrder: 6,
    featuredFeeCents: 900,
    attributeSchema: FURNITURE_ATTRS,
  },
] as const;

const LOCATION_SEED = [
  {
    id: seedUuid("location:addis-ababa"),
    slug: "addis-ababa-et",
    name: "Addis Ababa, ET",
    region: "Addis Ababa",
    countryCode: "ET",
  },
  {
    id: seedUuid("location:san-francisco"),
    slug: "san-francisco-ca",
    name: "San Francisco, CA",
    region: "California",
    countryCode: "US",
  },
  {
    id: seedUuid("location:new-york"),
    slug: "new-york-ny",
    name: "New York, NY",
    region: "New York",
    countryCode: "US",
  },
  {
    id: seedUuid("location:austin"),
    slug: "austin-tx",
    name: "Austin, TX",
    region: "Texas",
    countryCode: "US",
  },
  {
    id: seedUuid("location:london"),
    slug: "london-uk",
    name: "London, UK",
    region: "England",
    countryCode: "GB",
  },
] as const;

/** Password shared by the three demo accounts (portfolio one-click login). */
export const DEMO_PASSWORD = "Demo1234!";

/** Demo accounts eligible for one-click portfolio login (email -> seed id). */
export const DEMO_ACCOUNTS = [
  {
    label: "Elena (SF)",
    email: "elena.vance@opentrove.dev",
    seedId: "usr_elena_vance",
    phoneNumber: "+14155550131",
  },
  {
    label: "Dawit (Addis)",
    email: "dawit.bekele@opentrove.dev",
    seedId: "usr_dawit_bekele",
    phoneNumber: "+251911223344",
  },
  {
    label: "Demo Admin",
    email: "admin@opentrove.dev",
    seedId: "usr_opentrove_admin",
    phoneNumber: "+251911000001",
  },
] as const;

/**
 * Better Auth-compatible scrypt hash (`${salt}:${key}`, N=16384, r=16,
 * p=1, 64-byte key, NFKC-normalized password). The salt is deterministic
 * per email so seed reruns produce identical, stable hashes.
 */
function hashDemoPassword(email: string): string {
  const salt = createHash("sha256")
    .update(`opentrove-demo-salt:${email}`)
    .digest("hex")
    .slice(0, 32); // 16 bytes hex, matching Better Auth's random salt width
  const key = scryptSync(DEMO_PASSWORD.normalize("NFKC"), salt, 64, {
    N: 16384,
    r: 16,
    p: 1,
    maxmem: 128 * 16384 * 16 * 2,
  });
  return `${salt}:${key.toString("hex")}`;
}

/** Admin + the six prototype demo users (Nova Deals Hub is flagged). */
const USER_SEED = [
  {
    id: "usr_opentrove_admin",
    name: "OpenTrove Admin",
    email: "admin@opentrove.dev",
    emailVerified: true,
    phoneNumber: "+251911000001",
    handle: "admin",
    locationCity: "Addis Ababa",
    bio: "Platform operations.",
    kycStatus: "verified" as const,
    trustScore: 100,
    rating: "5.00",
    reviewsCount: 0,
    avatarBg: "bg-[#4F46E5]",
    role: "admin",
  },
  {
    id: "usr_elena_vance",
    name: "Elena Vance",
    email: "elena.vance@opentrove.dev",
    emailVerified: true,
    phoneNumber: "+14155550131",
    handle: "elena",
    locationCity: "San Francisco",
    bio: "Product designer decluttering studio gear. Meetups around SoMa.",
    kycStatus: "verified" as const,
    trustScore: 92,
    rating: "4.90",
    reviewsCount: 34,
    avatarBg: "bg-[#7548D2]",
  },
  {
    id: "usr_marcus_chen",
    name: "Marcus Chen",
    email: "marcus.chen@opentrove.dev",
    emailVerified: true,
    handle: "marcus",
    locationCity: "New York",
    bio: "Camera nerd. Everything shipped insured from Brooklyn.",
    kycStatus: "verified" as const,
    trustScore: 88,
    rating: "4.70",
    reviewsCount: 21,
    avatarBg: "bg-[#261598]",
  },
  {
    id: "usr_soren_lindqvist",
    name: "Soren Lindqvist",
    email: "soren.lindqvist@opentrove.dev",
    emailVerified: true,
    handle: "soren",
    locationCity: "Austin",
    bio: "Collector cars and watches. PPI welcome.",
    kycStatus: "verified" as const,
    trustScore: 96,
    rating: "5.00",
    reviewsCount: 58,
    avatarBg: "bg-[#010094]",
  },
  {
    id: "usr_dawit_bekele",
    name: "Dawit Bekele",
    email: "dawit.bekele@opentrove.dev",
    emailVerified: true,
    phoneNumber: "+251911223344",
    handle: "dawit",
    locationCity: "Addis Ababa",
    bio: "Bole-based. Cars and rentals, cash or Telebirr.",
    kycStatus: "verified" as const,
    trustScore: 85,
    rating: "4.80",
    reviewsCount: 12,
    avatarBg: "bg-[#4F46E5]",
  },
  {
    id: "usr_liam_oconnor",
    name: "Liam O'Connor",
    email: "liam.oconnor@opentrove.dev",
    emailVerified: true,
    handle: "liam",
    locationCity: "London",
    bio: "Flats and furniture across North London.",
    kycStatus: "pending" as const,
    trustScore: 74,
    rating: "4.30",
    reviewsCount: 6,
    avatarBg: "bg-[#13113A]",
  },
  {
    id: "usr_nova_deals_hub",
    name: "Nova Deals Hub",
    email: "nova@opentrove.dev",
    emailVerified: true,
    handle: "novadeals",
    locationCity: "New York",
    bio: "Wholesale blowouts, wire transfer preferred.",
    kycStatus: "unverified" as const,
    trustScore: 30,
    rating: "3.10",
    reviewsCount: 4,
    avatarBg: "bg-[#1A1652]",
    banned: true,
    banReason: "Repeated scam listings.",
  },
] as const;

const cat = (slug: string): string => seedUuid(`category:${slug}`);
const loc = (slug: string): string => seedUuid(`location:${slug}`);

/**
 * Per-user storefront preferences (Phase 3). Keyed by the deterministic
 * seed user ids, so reruns stay no-ops via `onConflictDoNothing`.
 */
const USER_PREFERENCES_SEED = [
  {
    userId: "usr_opentrove_admin",
    preferredCurrency: "USD" as const,
    defaultLocation: "Addis Ababa, ET",
    searchRadiusKm: 50,
    compactCards: true,
    theme: "dark" as const,
  },
  {
    userId: "usr_elena_vance",
    preferredCurrency: "USD" as const,
    defaultLocation: "San Francisco, CA",
    searchRadiusKm: 25,
  },
  {
    userId: "usr_marcus_chen",
    preferredCurrency: "USD" as const,
    defaultLocation: "New York, NY",
    searchRadiusKm: 30,
  },
  {
    userId: "usr_soren_lindqvist",
    preferredCurrency: "USD" as const,
    defaultLocation: "Austin, TX",
    searchRadiusKm: 100,
  },
  {
    userId: "usr_dawit_bekele",
    preferredCurrency: "ETB" as const,
    defaultLocation: "Addis Ababa, ET",
    searchRadiusKm: 15,
    compactCards: true,
  },
  {
    userId: "usr_liam_oconnor",
    preferredCurrency: "EUR" as const,
    defaultLocation: "London, UK",
    searchRadiusKm: 40,
  },
  {
    userId: "usr_nova_deals_hub",
    preferredCurrency: "USD" as const,
    defaultLocation: "New York, NY",
    priceAlerts: false,
  },
] as const;

/** The twelve prototype listings (AD-4821 … AD-4777). */
const LISTING_SEED = [
  {
    id: seedUuid("listing:AD-4821"),
    publicId: "AD-4821",
    slug: "macbook-pro-m4-max-48gb",
    userId: "usr_elena_vance",
    categoryId: cat("electronics"),
    locationId: loc("san-francisco"),
    title: "MacBook Pro M4 Max 48GB — Sealed",
    description:
      "Sealed MacBook Pro M4 Max with 48GB unified memory and 1TB SSD. AppleCare+ until 2027, purchased for a project that shipped early. Battery health 96%, zero dead pixels. Local meetup in San Francisco or insured shipping.",
    priceCents: 289900,
    condition: "like_new" as const,
    status: "approved" as const,
    featured: true,
    featuredTier: "featured" as const,
    featuredUntil: daysFromNow(11),
    riskScore: 98,
    attributes: {
      brand: "Apple",
      chip_cpu: "Apple M4 Max",
      storage: "48GB Unified / 1TB SSD",
      battery_health: "96%",
      warranty: "AppleCare+ until 2027",
    },
    viewsCount: 342,
    savesCount: 18,
    publishedAt: daysAgo(5),
    createdAt: daysAgo(6),
  },
  {
    id: seedUuid("listing:AD-4816"),
    publicId: "AD-4816",
    slug: "iphone-16-pro-max-512gb",
    userId: "usr_marcus_chen",
    categoryId: cat("electronics"),
    locationId: loc("new-york"),
    title: "iPhone 16 Pro Max 512GB Natural Titanium",
    description:
      "iPhone 16 Pro Max, 512GB, natural titanium. Battery health 89%, always cased with a screen protector on. Includes original box, braided USB-C cable, and a MagSafe wallet. Unlocked, works with any carrier.",
    priceCents: 114900,
    condition: "good" as const,
    status: "approved" as const,
    attributes: {
      brand: "Apple",
      chip_cpu: "A18 Pro",
      storage: "512GB",
      battery_health: "89%",
      warranty: "None",
    },
    viewsCount: 156,
    savesCount: 7,
    publishedAt: daysAgo(3),
    createdAt: daysAgo(4),
  },
  {
    id: seedUuid("listing:AD-4808"),
    publicId: "AD-4808",
    slug: "porsche-911-carrera-gts-2024",
    userId: "usr_soren_lindqvist",
    categoryId: cat("vehicles"),
    locationId: loc("austin"),
    title: "Porsche 911 Carrera GTS 2024 — 8-Speed PDK",
    description:
      "2024 Porsche 911 Carrera GTS in Gentian Blue Metallic over black leather. 8-Speed PDK, Sport Chrono, front axle lift, 1,240 miles. Clean title, never tracked, full PPF. PPI welcome at your shop of choice.",
    priceCents: 13850000,
    condition: "like_new" as const,
    status: "approved" as const,
    featured: true,
    featuredTier: "spotlight" as const,
    featuredUntil: daysFromNow(9),
    riskScore: 97,
    attributes: {
      year: 2024,
      mileage: "1,240 mi",
      transmission: "8-Speed PDK",
      title_status: "Clean",
    },
    viewsCount: 205,
    savesCount: 31,
    publishedAt: daysAgo(2),
    createdAt: daysAgo(3),
  },
  {
    id: seedUuid("listing:AD-4803"),
    publicId: "AD-4803",
    slug: "toyota-land-cruiser-vxr-2022",
    userId: "usr_dawit_bekele",
    categoryId: cat("vehicles"),
    locationId: loc("addis-ababa"),
    title: "Toyota Land Cruiser VXR 2022 — 28,500 km",
    description:
      "2022 Land Cruiser VXR, petrol V8, 28,500 km on the clock. Full service history at Toyota Ethiopia, new all-terrain tires, clean title. Serious buyers can inspect in Bole any weekday.",
    priceCents: 6200000,
    condition: "good" as const,
    status: "approved" as const,
    attributes: {
      year: 2022,
      mileage: "28,500 km",
      transmission: "Automatic",
      title_status: "Clean",
    },
    viewsCount: 98,
    savesCount: 5,
    publishedAt: daysAgo(8),
    createdAt: daysAgo(9),
  },
  {
    id: seedUuid("listing:AD-4798"),
    publicId: "AD-4798",
    slug: "2bed-apartment-bole-addis",
    userId: "usr_dawit_bekele",
    categoryId: cat("realestate"),
    locationId: loc("addis-ababa"),
    title: "2-Bed Apartment in Bole — Furnished",
    description:
      "Furnished 2-bedroom, 2-bathroom apartment in Bole, 1,180 sqft. Inverter AC, backup generator, elevator, gated parking. 12-month lease preferred; monthly rent negotiable for long stays.",
    priceCents: 85000,
    currency: "USD",
    priceSuffix: "/mo",
    isNegotiable: false,
    condition: "not_applicable" as const,
    status: "approved" as const,
    attributes: {
      bedrooms: 2,
      bathrooms: "2",
      area_sqft: 1180,
      lease_term: "12 Months",
    },
    viewsCount: 141,
    savesCount: 9,
    publishedAt: daysAgo(10),
    createdAt: daysAgo(10),
  },
  {
    id: seedUuid("listing:AD-4795"),
    publicId: "AD-4795",
    slug: "sony-a7-iv-creator-kit",
    userId: "usr_marcus_chen",
    categoryId: cat("cameras"),
    locationId: loc("new-york"),
    title: "Sony A7 IV Creator Kit with 28-70mm",
    description:
      "Sony A7 IV body with the 28-70mm kit lens, two OEM batteries, dual charger, and a Pelican case. 12,450 shutter actuations, sensor cleaned last month. E-mount, ready to shoot.",
    priceCents: 245000,
    condition: "like_new" as const,
    status: "approved" as const,
    featured: true,
    featuredTier: "featured" as const,
    featuredUntil: daysFromNow(6),
    riskScore: 95,
    attributes: {
      sensor: "33MP Full-Frame BSI",
      shutter_count: 12450,
      mount: "E-Mount",
    },
    viewsCount: 187,
    savesCount: 12,
    publishedAt: daysAgo(7),
    createdAt: daysAgo(7),
  },
  {
    id: seedUuid("listing:AD-4791"),
    publicId: "AD-4791",
    slug: "rolex-submariner-date-41mm",
    userId: "usr_elena_vance",
    categoryId: cat("watches"),
    locationId: loc("san-francisco"),
    title: "Rolex Submariner Date 41mm — Box & Papers",
    description:
      "Rolex Submariner Date 126610LN, 41mm, purchased 2023. Complete set: box, papers, warranty card, extra link. Automatic movement keeps +1s/day. No dings, light desk diver marks on the clasp only.",
    priceCents: 1190000,
    condition: "like_new" as const,
    status: "approved" as const,
    featured: true,
    featuredTier: "featured" as const,
    featuredUntil: daysFromNow(4),
    riskScore: 99,
    attributes: {
      movement: "Automatic",
      case_mm: 41,
      box_papers: true,
    },
    viewsCount: 289,
    savesCount: 26,
    publishedAt: daysAgo(12),
    createdAt: daysAgo(12),
  },
  {
    id: seedUuid("listing:AD-4788"),
    publicId: "AD-4788",
    slug: "walnut-mid-century-sideboard",
    userId: "usr_liam_oconnor",
    categoryId: cat("furniture"),
    locationId: loc("london"),
    title: "Walnut Mid-Century Sideboard — 180cm",
    description:
      "Solid walnut mid-century sideboard, 180 x 45 x 78 cm, with dovetail drawers and a restored oil finish. One small water ring on the top (pictured). Delivery available across North London.",
    priceCents: 68000,
    currency: "GBP",
    condition: "good" as const,
    status: "approved" as const,
    attributes: {
      dimensions: "180 x 45 x 78 cm",
      material: "Solid Walnut",
      delivery_available: true,
    },
    viewsCount: 76,
    savesCount: 4,
    publishedAt: daysAgo(9),
    createdAt: daysAgo(9),
  },
  {
    id: seedUuid("listing:AD-4785"),
    publicId: "AD-4785",
    slug: "canon-eos-r6-mark-ii-kit",
    userId: "usr_liam_oconnor",
    categoryId: cat("cameras"),
    locationId: loc("london"),
    title: "Canon EOS R6 Mark II Kit",
    description:
      "Canon EOS R6 Mark II with RF 24-105mm f/4L. 9,800 shutter count, bought new in 2024. Includes two batteries, a 128GB CFexpress card, and the original box. RF-mount, collection preferred in Islington.",
    priceCents: 189900,
    condition: "like_new" as const,
    status: "pending" as const,
    riskScore: 88,
    riskReasons: ["seller_not_verified:kyc_pending"],
    attributes: {
      sensor: "24MP Full-Frame",
      shutter_count: 9800,
      mount: "RF-Mount",
    },
    viewsCount: 12,
    savesCount: 1,
    createdAt: daysAgo(1),
  },
  {
    id: seedUuid("listing:AD-4782"),
    publicId: "AD-4782",
    slug: "studio-apartment-old-airport",
    userId: "usr_dawit_bekele",
    categoryId: cat("realestate"),
    locationId: loc("addis-ababa"),
    title: "Studio Apartment near Old Airport",
    description:
      "Bright 520 sqft studio near Old Airport, freshly painted, new kitchen appliances, water tank + pump included. Monthly lease available for expats. Building has 24/7 security.",
    priceCents: 60000,
    priceSuffix: "/mo",
    condition: "not_applicable" as const,
    status: "pending" as const,
    riskScore: 90,
    attributes: {
      bedrooms: 1,
      bathrooms: "1",
      area_sqft: 520,
      lease_term: "Monthly",
    },
    viewsCount: 8,
    savesCount: 0,
    createdAt: daysAgo(1),
  },
  {
    id: seedUuid("listing:AD-4780"),
    publicId: "AD-4780",
    slug: "herman-miller-aeron-remastered",
    userId: "usr_marcus_chen",
    categoryId: cat("furniture"),
    locationId: loc("new-york"),
    title: "Herman Miller Aeron Remastered — Size B",
    description:
      "Herman Miller Aeron Remastered, size B, graphite mesh with polished aluminum base. Fully functional, new casters, non-smoking studio. Pickup in Brooklyn; no shipping on this one.",
    priceCents: 45000,
    condition: "good" as const,
    status: "sold" as const,
    attributes: {
      dimensions: "Standard B",
      material: "Graphite Mesh",
      delivery_available: false,
    },
    viewsCount: 64,
    savesCount: 2,
    publishedAt: daysAgo(15),
    createdAt: daysAgo(16),
  },
  {
    id: seedUuid("listing:AD-4777"),
    publicId: "AD-4777",
    slug: "samsung-85-qled-qn90d-blowout",
    userId: "usr_nova_deals_hub",
    categoryId: cat("electronics"),
    locationId: loc("new-york"),
    title: 'Samsung 85" QLED QN90D — 90% OFF Blowout',
    description:
      "BRAND NEW Samsung 85 inch QN90D, 90% OFF retail. Wire transfer only, no returns, no inspections. WhatsApp only for fast deals — do not message on platform. Limited stock, first come first served.",
    priceCents: 19900,
    condition: "brand_new" as const,
    status: "flagged" as const,
    riskScore: 8,
    riskReasons: [
      "scam_keyword:90% off",
      "scam_keyword:wire transfer",
      "scam_keyword:whatsapp only",
      "price_anomaly:93% below category median",
    ],
    similarityFlag: false,
    attributes: { brand: "Samsung" },
    viewsCount: 8,
    savesCount: 0,
    createdAt: daysAgo(2),
  },
] as const;

/**
 * Real gallery photography per listing (Phase 9A). Each URL is a verified,
 * hotlinkable image on the image-search CDN — the storefront and the
 * landing `HeroPreview` render actual product photos instead of the demo
 * CDN placeholders used before v2. Two images per listing, position 1 = 01.
 */
const SEED_LISTING_IMAGES: Record<string, readonly [string, string]> = {
  "AD-4821": [
    "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/65104fc1b645.jpg",
    "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/b20537ab9971.jpg",
  ],
  "AD-4816": [
    "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/72d17629edd3.jpg",
    "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/516af6f01a0a.jpg",
  ],
  "AD-4808": [
    "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/8bc0838191bf.jpg",
    "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/eafbcecdc7ea.jpg",
  ],
  "AD-4803": [
    "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/c6377f5357d0.jpg",
    "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/e9903acbe1a1.jpg",
  ],
  "AD-4798": [
    "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/6f856e61e0e7.jpg",
    "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/55a98b6e3e53.jpg",
  ],
  "AD-4795": [
    "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/c74d83ac9e45.jpg",
    "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/ec68e1f33770.jpg",
  ],
  "AD-4791": [
    "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/025053732688.jpg",
    "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/389548f61a7c.jpg",
  ],
  "AD-4788": [
    "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/29709297b636.jpg",
    "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/f05cbda960ce.jpg",
  ],
  "AD-4785": [
    "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/7f614ecd81bc.jpg",
    "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/090781718c3d.jpg",
  ],
  "AD-4782": [
    "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/e4f726064b47.jpeg",
    "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/13882826e00f.jpg",
  ],
  "AD-4780": [
    "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/4b51aef6cb47.jpg",
    "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/2e56fa516298.jpg",
  ],
  "AD-4777": [
    "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/1199fb1f2110.jpg",
    "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/e98f84fd68dc.jpg",
  ],
};

/** Deterministic gallery images per listing (real photography, 2 per ad). */
const IMAGE_SEED = LISTING_SEED.flatMap((listing) =>
  (SEED_LISTING_IMAGES[listing.publicId] ?? [null, null]).map((url, index) => ({
    id: seedUuid(`image:${listing.publicId}:${index + 1}`),
    listingId: listing.id,
    url:
      url ??
      `https://cdn.opentrove.dev/listings/${listing.publicId.toLowerCase()}/${String(index + 1).padStart(2, "0")}.jpg`,
    storageKey: `listings/${listing.publicId.toLowerCase()}/${String(index + 1).padStart(2, "0")}.jpg`,
    position: index,
    altText: `${listing.title} — photo ${index + 1}`,
  })),
);

const CONVERSATION_SEED = [
  {
    id: seedUuid("conversation:AD-4821:marcus"),
    listingId: seedUuid("listing:AD-4821"),
    buyerId: "usr_marcus_chen",
    sellerId: "usr_elena_vance",
    lastMessageAt: daysAgo(2),
    createdAt: daysAgo(4),
  },
  {
    id: seedUuid("conversation:AD-4791:dawit"),
    listingId: seedUuid("listing:AD-4791"),
    buyerId: "usr_dawit_bekele",
    sellerId: "usr_elena_vance",
    lastMessageAt: daysAgo(1),
    createdAt: daysAgo(3),
  },
] as const;

const MESSAGE_SEED = [
  {
    id: seedUuid("message:AD-4821:1"),
    conversationId: seedUuid("conversation:AD-4821:marcus"),
    senderId: "usr_marcus_chen",
    body: "Hi Elena! Is the MacBook still sealed with the plastic wrap on the box?",
    createdAt: daysAgo(4),
    readAt: daysAgo(4),
  },
  {
    id: seedUuid("message:AD-4821:2"),
    conversationId: seedUuid("conversation:AD-4821:marcus"),
    senderId: "usr_elena_vance",
    body: "Hey Marcus — yes, factory sealed. I can meet around SoMa on Thursday if that works.",
    createdAt: daysAgo(3),
    readAt: daysAgo(3),
  },
  {
    id: seedUuid("message:AD-4821:3"),
    conversationId: seedUuid("conversation:AD-4821:marcus"),
    senderId: "usr_marcus_chen",
    body: "Perfect, Thursday at noon works. I'll bring cash or we can do a bank transfer on the spot.",
    createdAt: daysAgo(2),
  },
  {
    id: seedUuid("message:AD-4791:1"),
    conversationId: seedUuid("conversation:AD-4791:dawit"),
    senderId: "usr_dawit_bekele",
    body: "Hello, would you consider a wire once the watch is authenticated at a local Rolex dealer?",
    createdAt: daysAgo(3),
    readAt: daysAgo(2),
  },
  {
    id: seedUuid("message:AD-4791:2"),
    conversationId: seedUuid("conversation:AD-4791:dawit"),
    senderId: "usr_elena_vance",
    body: "Happy to meet at an AD for authentication. On-platform payment only, though — house rules!",
    createdAt: daysAgo(1),
  },
] as const;

const FAVORITE_SEED = [
  { userId: "usr_marcus_chen", listingId: seedUuid("listing:AD-4821"), createdAt: daysAgo(3) },
  { userId: "usr_dawit_bekele", listingId: seedUuid("listing:AD-4791"), createdAt: daysAgo(2) },
] as const;

const REPORT_SEED = [
  {
    id: seedUuid("report:RPT-902"),
    publicId: "RPT-902",
    listingId: seedUuid("listing:AD-4777"),
    reporterId: "usr_elena_vance",
    reason: "Suspected scam listing",
    details:
      "New seller, 90% off price, demands wire transfer and WhatsApp only. Classic blowout scam pattern.",
    severity: "high" as const,
    status: "open" as const,
    createdAt: daysAgo(2),
  },
  {
    id: seedUuid("report:RPT-899"),
    publicId: "RPT-899",
    listingId: seedUuid("listing:AD-4816"),
    reporterId: "usr_dawit_bekele",
    reason: "Price differs from photos",
    details: "Photos show a 256GB model but the title says 512GB — asking for clarification.",
    severity: "medium" as const,
    status: "open" as const,
    createdAt: daysAgo(1),
  },
] as const;

const TRANSACTION_SEED = [
  {
    id: seedUuid("transaction:TX-7801"),
    publicId: "TX-7801",
    listingId: seedUuid("listing:AD-4821"),
    userId: "usr_elena_vance",
    tier: "featured",
    amountCents: 900,
    status: "paid" as const,
    createdAt: daysAgo(6),
  },
  {
    id: seedUuid("transaction:TX-7802"),
    publicId: "TX-7802",
    listingId: seedUuid("listing:AD-4808"),
    userId: "usr_soren_lindqvist",
    tier: "spotlight",
    amountCents: 2900,
    status: "paid" as const,
    createdAt: daysAgo(3),
  },
  {
    id: seedUuid("transaction:TX-7803"),
    publicId: "TX-7803",
    listingId: seedUuid("listing:AD-4791"),
    userId: "usr_elena_vance",
    tier: "featured",
    amountCents: 900,
    status: "paid" as const,
    createdAt: daysAgo(12),
  },
  {
    id: seedUuid("transaction:TX-7804"),
    publicId: "TX-7804",
    listingId: seedUuid("listing:AD-4795"),
    userId: "usr_marcus_chen",
    tier: "featured",
    amountCents: 900,
    status: "paid" as const,
    createdAt: daysAgo(7),
  },
  {
    id: seedUuid("transaction:TX-7805"),
    publicId: "TX-7805",
    listingId: seedUuid("listing:AD-4788"),
    userId: "usr_liam_oconnor",
    tier: "featured",
    amountCents: 900,
    status: "pending" as const,
    createdAt: daysAgo(1),
  },
] as const;

const WEBHOOK_SEED = [
  {
    id: seedUuid("webhook:WH-101"),
    publicId: "WH-101",
    url: "https://example.com/hooks/opentrove",
    secret: seedWebhookSecret("WH-101"),
    events: ["listing.created", "listing.moderated", "boost.paid"],
  },
  {
    id: seedUuid("webhook:WH-102"),
    publicId: "WH-102",
    url: "https://ops.opentrove.dev/hooks/reports",
    secret: seedWebhookSecret("WH-102"),
    events: ["report.created"],
  },
] as const;

/**
 * Delivery ledger seed (Phase 9C): eight deterministic rows across the two
 * seeded webhooks — five successful `200` deliveries and three failures
 * (two `500` responses + one timeout) so 1-click Retry and the success-rate
 * summary demonstrate out of the box.
 */
const WEBHOOK_DELIVERY_SEED: WebhookDelivery[] = [
  {
    id: seedUuid("delivery:WH-101:1"),
    webhookId: seedUuid("webhook:WH-101"),
    event: "listing.created",
    attempt: 1,
    ok: true,
    statusCode: 200,
    latencyMs: 142,
    requestPayload: {
      id: seedUuid("delivery-payload:WH-101:1"),
      event: "listing.created",
      data: { listing: { publicId: "AD-4821", title: "MacBook Pro M4 Max" } },
    },
    responseBody: '{"received":true}',
    errorText: null,
    createdAt: daysAgo(6),
  },
  {
    id: seedUuid("delivery:WH-101:2"),
    webhookId: seedUuid("webhook:WH-101"),
    event: "listing.moderated",
    attempt: 1,
    ok: true,
    statusCode: 200,
    latencyMs: 98,
    requestPayload: {
      id: seedUuid("delivery-payload:WH-101:2"),
      event: "listing.moderated",
      data: { listing: { publicId: "AD-4777" }, decision: { action: "flag" } },
    },
    responseBody: '{"received":true}',
    errorText: null,
    createdAt: daysAgo(2),
  },
  {
    id: seedUuid("delivery:WH-101:3"),
    webhookId: seedUuid("webhook:WH-101"),
    event: "boost.paid",
    attempt: 1,
    ok: false,
    statusCode: 500,
    latencyMs: 210,
    requestPayload: {
      id: seedUuid("delivery-payload:WH-101:3"),
      event: "boost.paid",
      data: { transaction: { publicId: "TX-7802" }, tier: "spotlight" },
    },
    responseBody: '{"error":"internal subscriber failure"}',
    errorText: "Subscriber responded HTTP 500",
    createdAt: daysAgo(1),
  },
  {
    id: seedUuid("delivery:WH-101:4"),
    webhookId: seedUuid("webhook:WH-101"),
    event: "boost.paid",
    attempt: 2,
    ok: true,
    statusCode: 200,
    latencyMs: 121,
    requestPayload: {
      id: seedUuid("delivery-payload:WH-101:3"),
      event: "boost.paid",
      data: { transaction: { publicId: "TX-7802" }, tier: "spotlight" },
    },
    responseBody: '{"received":true}',
    errorText: null,
    createdAt: daysAgo(1),
  },
  {
    id: seedUuid("delivery:WH-101:5"),
    webhookId: seedUuid("webhook:WH-101"),
    event: "listing.created",
    attempt: 1,
    ok: false,
    statusCode: null,
    latencyMs: 5003,
    requestPayload: {
      id: seedUuid("delivery-payload:WH-101:5"),
      event: "listing.created",
      data: { listing: { publicId: "AD-4785" } },
    },
    responseBody: null,
    errorText: "The operation was aborted due to reaching the timeout of 5000 milliseconds",
    createdAt: hoursAgo(9),
  },
  {
    id: seedUuid("delivery:WH-102:1"),
    webhookId: seedUuid("webhook:WH-102"),
    event: "report.created",
    attempt: 1,
    ok: true,
    statusCode: 200,
    latencyMs: 87,
    requestPayload: {
      id: seedUuid("delivery-payload:WH-102:1"),
      event: "report.created",
      data: { report: { publicId: "RPT-902", reason: "Suspected scam" } },
    },
    responseBody: '{"received":true}',
    errorText: null,
    createdAt: daysAgo(2),
  },
  {
    id: seedUuid("delivery:WH-102:2"),
    webhookId: seedUuid("webhook:WH-102"),
    event: "report.created",
    attempt: 1,
    ok: false,
    statusCode: 500,
    latencyMs: 174,
    requestPayload: {
      id: seedUuid("delivery-payload:WH-102:2"),
      event: "report.created",
      data: { report: { publicId: "RPT-903" } },
    },
    responseBody: null,
    errorText: "Subscriber responded HTTP 500",
    createdAt: hoursAgo(30),
  },
  {
    id: seedUuid("delivery:WH-102:3"),
    webhookId: seedUuid("webhook:WH-102"),
    event: "ping",
    attempt: 1,
    ok: true,
    statusCode: 200,
    latencyMs: 64,
    requestPayload: {
      id: seedUuid("delivery-payload:WH-102:3"),
      event: "ping",
      data: { ping: true },
    },
    responseBody: '{"pong":true}',
    errorText: null,
    createdAt: hoursAgo(3),
  },
];

/**
 * Prototype queue rows whose SLA clock is deliberately aged so the ops
 * badges show every band immediately (amber >15m, orange >1h, rose >24h).
 */
const SLA_AGED_PROTOTYPES = [
  { publicId: "AD-4777", status: "flagged", hours: 36 },
  { publicId: "AD-4782", status: "pending", hours: 30 },
  { publicId: "AD-4785", status: "pending", hours: 2 },
] as const;

const AUDIT_LOG_SEED = [
  {
    id: seedUuid("audit:AUD-0501"),
    publicId: "AUD-0501",
    stream: "moderation" as const,
    actorLabel: "Trust Engine",
    action: "listing.flagged",
    summary: "AD-4777 auto-flagged: scam keywords and 93% price anomaly detected.",
    targetType: "listing",
    targetId: "AD-4777",
    metadata: { riskScore: 8, riskReasons: 4 },
    createdAt: daysAgo(2),
  },
  {
    id: seedUuid("audit:AUD-0502"),
    publicId: "AUD-0502",
    stream: "billing" as const,
    actorLabel: "System",
    action: "boost.paid",
    summary: "TX-7802 spotlight boost paid for AD-4808 ($29.00).",
    targetType: "transaction",
    targetId: "TX-7802",
    metadata: { tier: "spotlight", amountCents: 2900 },
    createdAt: daysAgo(3),
  },
  {
    id: seedUuid("audit:AUD-0503"),
    publicId: "AUD-0503",
    stream: "system" as const,
    actorLabel: "OpenTrove Admin",
    action: "settings.updated",
    summary: "Platform settings tuned: risk-gated moderation kept, escrow beta enabled.",
    targetType: "settings",
    targetId: "singleton",
    metadata: { moderationMode: "risk_gated" },
    createdAt: daysAgo(13),
  },
  {
    id: seedUuid("audit:AUD-0504"),
    publicId: "AUD-0504",
    stream: "moderation" as const,
    actorLabel: "Elena Vance",
    action: "report.opened",
    summary: "RPT-902 opened against AD-4777 (suspected scam).",
    targetType: "report",
    targetId: "RPT-902",
    metadata: { severity: "high" },
    createdAt: daysAgo(2),
  },
] as const;

// ---------------------------------------------------------------------------
// Seeder
// ---------------------------------------------------------------------------

/** Row counts asserted after seeding. */
export interface SeedResult {
  users: number;
  userPreferences: number;
  categories: number;
  locations: number;
  listings: number;
  listingImages: number;
  conversations: number;
  messages: number;
  favorites: number;
  reports: number;
  transactions: number;
  webhooks: number;
  webhookDeliveries: number;
  auditLogs: number;
  announcements: number;
  platformSettings: number;
}

async function count(db: OpenTroveDatabase, table: string): Promise<number> {
  const result = await db.execute<{ n: number }>(
    sql`select count(*)::int as n from ${sql.identifier(table)}`,
  );
  return Number(result.rows[0]?.n ?? 0);
}

/**
 * Seeds the full OpenTrove prototype dataset. Safe to run repeatedly:
 * every insert uses `onConflictDoNothing` on deterministic primary or
 * unique keys, so a second run is a no-op.
 */
export async function seedOpenTrove(db: OpenTroveDatabase): Promise<SeedResult> {
  await db
    .insert(categories)
    .values([...CATEGORY_SEED])
    .onConflictDoNothing();
  await db
    .insert(locations)
    .values([...LOCATION_SEED])
    .onConflictDoNothing();
  await db
    .insert(user)
    .values([...USER_SEED])
    .onConflictDoNothing();

  // Backfill phone numbers for demo rows seeded before this feature.
  for (const demo of DEMO_ACCOUNTS) {
    await db
      .update(user)
      .set({ phoneNumber: demo.phoneNumber })
      .where(and(eq(user.email, demo.email), isNull(user.phoneNumber)));
  }

  // Better Auth credential accounts for the three demo users
  // (`providerId: "credential"`); deterministic ids keep reruns no-ops.
  await db
    .insert(account)
    .values(
      DEMO_ACCOUNTS.map((demo) => ({
        id: seedUuid(`account:credential:${demo.email}`),
        accountId: demo.seedId,
        providerId: "credential",
        userId: demo.seedId,
        password: hashDemoPassword(demo.email),
      })),
    )
    .onConflictDoNothing();

  const now = new Date();
  await db
    .insert(userPreferences)
    .values(
      USER_PREFERENCES_SEED.map((preferences) => ({
        ...preferences,
        updatedAt: now,
      })),
    )
    .onConflictDoNothing();

  const listingsWithDefaults: NewListing[] = LISTING_SEED.map((listing) => ({
    ...listing,
    currency: "currency" in listing ? listing.currency : "USD",
    riskReasons: "riskReasons" in listing ? [...listing.riskReasons] : undefined,
    attributes: { ...listing.attributes },
    expiresAt: daysFromNow(30),
    updatedAt: now,
  }));
  await db.insert(listings).values(listingsWithDefaults).onConflictDoNothing();
  // Upsert (not just insert) so existing deployments heal their gallery URLs:
  // Phase 9A replaced the demo-CDN placeholders with real photography, and
  // re-seeding must refresh the URLs on databases seeded before 9A.
  await db
    .insert(listingImages)
    .values(IMAGE_SEED)
    .onConflictDoUpdate({
      target: listingImages.id,
      set: {
        url: sql`excluded.url`,
        altText: sql`excluded.alt_text`,
        position: sql`excluded.position`,
      },
    });
  await db
    .insert(conversations)
    .values([...CONVERSATION_SEED])
    .onConflictDoNothing();
  await db
    .insert(messages)
    .values([...MESSAGE_SEED])
    .onConflictDoNothing();
  await db
    .insert(favorites)
    .values([...FAVORITE_SEED])
    .onConflictDoNothing();
  await db
    .insert(reports)
    .values([...REPORT_SEED])
    .onConflictDoNothing();
  await db
    .insert(transactions)
    .values([...TRANSACTION_SEED])
    .onConflictDoNothing();
  await db
    .insert(webhooks)
    .values(WEBHOOK_SEED.map((hook) => ({ ...hook, events: [...hook.events] })))
    .onConflictDoNothing();
  await db
    .insert(webhookDeliveries)
    .values([...WEBHOOK_DELIVERY_SEED])
    .onConflictDoNothing();
  // Age the prototype SLA clocks (idempotent relative-to-now update) so the
  // ops queue shows amber/orange/rose aging bands immediately, including on
  // databases seeded before Phase 9C.
  for (const prototype of SLA_AGED_PROTOTYPES) {
    await db
      .update(listings)
      .set({ statusChangedAt: hoursAgo(prototype.hours) })
      .where(and(eq(listings.publicId, prototype.publicId), eq(listings.status, prototype.status)));
  }
  await db
    .insert(auditLogs)
    .values([...AUDIT_LOG_SEED])
    .onConflictDoNothing();
  await db
    .insert(announcements)
    .values({
      id: seedUuid("announcement:live"),
      text: "Welcome to the OpenTrove beta — zero listing fees during launch week. Trade safely: keep payments on-platform.",
      isActive: true,
      variant: "nebula",
      updatedAt: now,
    })
    .onConflictDoNothing();
  await db
    .insert(platformSettings)
    .values({ id: "singleton", updatedAt: now })
    .onConflictDoNothing();

  return {
    users: await count(db, "user"),
    userPreferences: await count(db, "user_preferences"),
    categories: await count(db, "categories"),
    locations: await count(db, "locations"),
    listings: await count(db, "listings"),
    listingImages: await count(db, "listing_images"),
    conversations: await count(db, "conversations"),
    messages: await count(db, "messages"),
    favorites: await count(db, "favorites"),
    reports: await count(db, "reports"),
    transactions: await count(db, "transactions"),
    webhooks: await count(db, "webhooks"),
    webhookDeliveries: await count(db, "webhook_deliveries"),
    auditLogs: await count(db, "audit_logs"),
    announcements: await count(db, "announcements"),
    platformSettings: await count(db, "platform_settings"),
  };
}

/**
 * Generates the next `AD-XXXXX` / `RPT-XXXXX` / `TX-XXXXX` public id.
 * Five digits keep auto-generated ids clear of the four-digit seed range.
 */
export function nextPublicId(prefix: "AD" | "RPT" | "TX" | "WH" | "AUD"): string {
  return `${prefix}-${String(10000 + Math.floor(Math.random() * 90000))}`;
}

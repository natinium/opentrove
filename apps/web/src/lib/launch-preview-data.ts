/**
 * Deterministic preview dataset for the landing page `HeroPreview` —
 * derived 1:1 from the real seed (`packages/db/src/seed.ts`) so the
 * marketing preview matches the live `/explore` demo exactly:
 *
 *   AD-4821 MacBook Pro M4 Max   (Elena Vance,    San Francisco, $2,899)
 *   AD-4816 iPhone 16 Pro Max    (Marcus Chen,    New York,      $1,149)
 *   AD-4808 Porsche 911 Carrera  (Soren Lindqvist, Austin,     $138,500)
 *   AD-4803 Land Cruiser VXR     (Dawit Bekele,   Addis Ababa,   $62,000)
 *   AD-4795 Sony A7 IV kit       (Marcus Chen,    New York,      $2,450)
 *   AD-4791 Rolex Submariner     (Soren Lindqvist, Austin,       $9,850)
 *   AD-4798 Bole 2-bed apartment (Dawit Bekele,   Addis Ababa,   $850/mo)
 *   AD-4788 Walnut sideboard     (Elena Vance,    San Francisco, $1,150)
 *   AD-4785 Canon EOS R6 Mark II (Marcus Chen,    New York,      $2,690)
 *
 * Everything is a plain constant: zero network calls, zero Suspense, safe
 * for SSR and `cacheComponents`. Image URLs are the real seeded gallery
 * photos (see `SEED_LISTING_IMAGES` in the db seed).
 */
import type { CardListing } from "@/components/market/listing-card";

/** Seeded `createdAt` offsets expressed as fixed ISO timestamps. */
const DAY_MS = 86_400_000;
/** Fixed build anchor so `timeAgo` output is stable within a render pass. */
const ANCHOR = Date.now();

function daysAgoIso(days: number): string {
  return new Date(ANCHOR - days * DAY_MS).toISOString();
}

const SELLERS = {
  elena: { name: "Elena Vance", kycStatus: "verified" as const, trustScore: 92 },
  marcus: { name: "Marcus Chen", kycStatus: "verified" as const, trustScore: 88 },
  soren: { name: "Soren Lindqvist", kycStatus: "verified" as const, trustScore: 96 },
  dawit: { name: "Dawit Bekele", kycStatus: "verified" as const, trustScore: 90 },
} as const;

const LOCATIONS = {
  sanFrancisco: { slug: "san-francisco-ca", name: "San Francisco, CA" },
  newYork: { slug: "new-york-ny", name: "New York, NY" },
  austin: { slug: "austin-tx", name: "Austin, TX" },
  addis: { slug: "addis-ababa-et", name: "Addis Ababa, ET" },
} as const;

const IMAGES = {
  AD_4821: "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/65104fc1b645.jpg",
  AD_4816: "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/72d17629edd3.jpg",
  AD_4808: "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/8bc0838191bf.jpg",
  AD_4803: "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/c6377f5357d0.jpg",
  AD_4798: "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/6f856e61e0e7.jpg",
  AD_4795: "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/c74d83ac9e45.jpg",
  AD_4791: "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/025053732688.jpg",
  AD_4788: "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/29709297b636.jpg",
  AD_4785: "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/7f614ecd81bc.jpg",
} as const;

/** The full preview feed, ordered like the live storefront (newest first). */
export const LAUNCH_PREVIEW_LISTINGS: readonly CardListing[] = [
  {
    id: "preview:AD-4808",
    publicId: "AD-4808",
    slug: "porsche-911-carrera-gts-2024",
    title: "Porsche 911 Carrera GTS 2024 — 8-Speed PDK",
    priceCents: 13_850_000,
    priceSuffix: "",
    condition: "like_new",
    status: "approved",
    featured: true,
    featuredTier: "spotlight",
    isNegotiable: false,
    attributes: { year: "2024", mileage: "1,240 mi", transmission: "8-Speed PDK" },
    viewsCount: 205,
    savesCount: 31,
    createdAt: daysAgoIso(3),
    imageUrl: IMAGES.AD_4808,
    seller: SELLERS.soren,
    category: { slug: "vehicles", name: "Vehicles", icon: "car" },
    location: LOCATIONS.austin,
  },
  {
    id: "preview:AD-4821",
    publicId: "AD-4821",
    slug: "macbook-pro-m4-max-48gb",
    title: "MacBook Pro M4 Max 48GB — Sealed",
    priceCents: 289_900,
    priceSuffix: "",
    condition: "like_new",
    status: "approved",
    featured: true,
    featuredTier: "featured",
    isNegotiable: false,
    attributes: { brand: "Apple", chip_cpu: "Apple M4 Max", storage: "48GB Unified / 1TB SSD" },
    viewsCount: 342,
    savesCount: 18,
    createdAt: daysAgoIso(6),
    imageUrl: IMAGES.AD_4821,
    seller: SELLERS.elena,
    category: { slug: "electronics", name: "Electronics", icon: "laptop" },
    location: LOCATIONS.sanFrancisco,
  },
  {
    id: "preview:AD-4816",
    publicId: "AD-4816",
    slug: "iphone-16-pro-max-512gb",
    title: "iPhone 16 Pro Max 512GB Natural Titanium",
    priceCents: 114_900,
    priceSuffix: "",
    condition: "good",
    status: "approved",
    featured: false,
    featuredTier: "standard",
    isNegotiable: true,
    attributes: { brand: "Apple", chip_cpu: "A18 Pro", storage: "512GB" },
    viewsCount: 156,
    savesCount: 7,
    createdAt: daysAgoIso(4),
    imageUrl: IMAGES.AD_4816,
    seller: SELLERS.marcus,
    category: { slug: "electronics", name: "Electronics", icon: "laptop" },
    location: LOCATIONS.newYork,
  },
  {
    id: "preview:AD-4795",
    publicId: "AD-4795",
    slug: "sony-a7-iv-creator-kit",
    title: "Sony A7 IV Creator Kit with 28-70mm",
    priceCents: 245_000,
    priceSuffix: "",
    condition: "like_new",
    status: "approved",
    featured: true,
    featuredTier: "featured",
    isNegotiable: false,
    attributes: { brand: "Sony", megapixels: "33MP", shutter_count: "12,450" },
    viewsCount: 264,
    savesCount: 22,
    createdAt: daysAgoIso(7),
    imageUrl: IMAGES.AD_4795,
    seller: SELLERS.marcus,
    category: { slug: "cameras", name: "Cameras", icon: "camera" },
    location: LOCATIONS.newYork,
  },
  {
    id: "preview:AD-4791",
    publicId: "AD-4791",
    slug: "rolex-submariner-date-41mm",
    title: "Rolex Submariner Date 41mm — Box & Papers",
    priceCents: 985_000,
    priceSuffix: "",
    condition: "like_new",
    status: "approved",
    featured: false,
    featuredTier: "standard",
    isNegotiable: false,
    attributes: { brand: "Rolex", year: "2023", box_papers: "Included" },
    viewsCount: 189,
    savesCount: 27,
    createdAt: daysAgoIso(9),
    imageUrl: IMAGES.AD_4791,
    seller: SELLERS.soren,
    category: { slug: "watches", name: "Watches", icon: "watch" },
    location: LOCATIONS.austin,
  },
  {
    id: "preview:AD-4803",
    publicId: "AD-4803",
    slug: "toyota-land-cruiser-vxr-2022",
    title: "Toyota Land Cruiser VXR 2022 — 28,500 km",
    priceCents: 6_200_000,
    priceSuffix: "",
    condition: "good",
    status: "approved",
    featured: false,
    featuredTier: "standard",
    isNegotiable: true,
    attributes: { year: "2022", mileage: "28,500 km", transmission: "Automatic" },
    viewsCount: 98,
    savesCount: 5,
    createdAt: daysAgoIso(9),
    imageUrl: IMAGES.AD_4803,
    seller: SELLERS.dawit,
    category: { slug: "vehicles", name: "Vehicles", icon: "car" },
    location: LOCATIONS.addis,
  },
  {
    id: "preview:AD-4798",
    publicId: "AD-4798",
    slug: "2bed-apartment-bole-addis",
    title: "2-Bed Apartment in Bole — Furnished",
    priceCents: 85_000,
    priceSuffix: "/mo",
    condition: "not_applicable",
    status: "approved",
    featured: false,
    featuredTier: "standard",
    isNegotiable: false,
    attributes: { bedrooms: "2", bathrooms: "2", area_sqft: "1,180" },
    viewsCount: 141,
    savesCount: 9,
    createdAt: daysAgoIso(10),
    imageUrl: IMAGES.AD_4798,
    seller: SELLERS.dawit,
    category: { slug: "realestate", name: "Real Estate", icon: "building-2" },
    location: LOCATIONS.addis,
  },
  {
    id: "preview:AD-4788",
    publicId: "AD-4788",
    slug: "walnut-mid-century-sideboard",
    title: "Walnut Mid-Century Sideboard — 180cm",
    priceCents: 115_000,
    priceSuffix: "",
    condition: "good",
    status: "approved",
    featured: false,
    featuredTier: "standard",
    isNegotiable: true,
    attributes: { material: "Solid walnut", width_cm: "180" },
    viewsCount: 87,
    savesCount: 11,
    createdAt: daysAgoIso(11),
    imageUrl: IMAGES.AD_4788,
    seller: SELLERS.elena,
    category: { slug: "furniture", name: "Furniture", icon: "armchair" },
    location: LOCATIONS.sanFrancisco,
  },
  {
    id: "preview:AD-4785",
    publicId: "AD-4785",
    slug: "canon-eos-r6-mark-ii-kit",
    title: "Canon EOS R6 Mark II Kit",
    priceCents: 269_000,
    priceSuffix: "",
    condition: "like_new",
    status: "approved",
    featured: false,
    featuredTier: "standard",
    isNegotiable: false,
    attributes: { brand: "Canon", megapixels: "24MP", shutter_count: "8,120" },
    viewsCount: 132,
    savesCount: 14,
    createdAt: daysAgoIso(12),
    imageUrl: IMAGES.AD_4785,
    seller: SELLERS.marcus,
    category: { slug: "cameras", name: "Cameras", icon: "camera" },
    location: LOCATIONS.newYork,
  },
];

/** Category tabs for the HeroPreview filter (All + seeded categories present). */
export const LAUNCH_PREVIEW_TABS = [
  { slug: null, label: "All" },
  { slug: "electronics", label: "Electronics" },
  { slug: "vehicles", label: "Vehicles" },
  { slug: "cameras", label: "Cameras" },
  { slug: "watches", label: "Watches" },
  { slug: "realestate", label: "Real Estate" },
  { slug: "furniture", label: "Furniture" },
] as const;

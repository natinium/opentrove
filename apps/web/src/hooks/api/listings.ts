"use client";

import type {
  CreateListingInput,
  ListingDetail,
  SearchListingsParams,
  UpdateListingInput,
} from "@opentrove/client";
/**
 * Listing hooks: infinite search over the storefront feed, single listing
 * detail, "My Listings" (all statuses), public seller listings, and the
 * create / update / delete / boost / report mutations.
 */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/hooks/use-session";
import { api } from "@/lib/api-client";

export function useListingsSearch(params: SearchListingsParams) {
  return useInfiniteQuery({
    queryKey: ["listings", "search", params],
    queryFn: ({ pageParam }) =>
      api.listings.searchPage({ ...params, cursor: pageParam || undefined }),
    initialPageParam: "" as string | undefined,
    getNextPageParam: (lastPage) => lastPage.meta?.nextCursor ?? undefined,
    staleTime: 30_000,
  });
}

export function useListing(id: string) {
  return useQuery<ListingDetail>({
    queryKey: ["listings", "detail", id],
    queryFn: () => api.listings.get(id, { trackView: true }),
    staleTime: 120_000,
  });
}

/** The signed-in user's own listings across every status. */
export function useMyListings() {
  const { isAuthenticated } = useSession();
  return useQuery({
    queryKey: ["listings", "mine"],
    queryFn: async () => {
      const page = await api.listings.searchPage({ mine: true, limit: 50, sort: "newest" });
      return page.items;
    },
    enabled: isAuthenticated,
    staleTime: 15_000,
  });
}

/** A seller's public, approved listings (seller profile pages). */
export function useSellerListings(sellerId: string) {
  return useQuery({
    queryKey: ["listings", "seller", sellerId],
    queryFn: async () => {
      const page = await api.listings.searchPage({ sellerId, limit: 50, sort: "newest" });
      return page.items;
    },
    staleTime: 30_000,
  });
}

function useListingMutationInvalidation() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ["listings"] });
  };
}

export function useCreateListing() {
  const invalidate = useListingMutationInvalidation();
  return useMutation({
    mutationFn: (body: CreateListingInput) => api.listings.create(body),
    onSuccess: invalidate,
  });
}

export function useUpdateListing() {
  const invalidate = useListingMutationInvalidation();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: UpdateListingInput }) =>
      api.listings.update(id, patch),
    onSuccess: invalidate,
  });
}

export function useDeleteListing() {
  const invalidate = useListingMutationInvalidation();
  return useMutation({
    mutationFn: (id: string) => api.listings.delete(id),
    onSuccess: invalidate,
  });
}

export function useBoostListing() {
  const invalidate = useListingMutationInvalidation();
  return useMutation({
    mutationFn: ({ id, tier }: { id: string; tier: "featured" | "spotlight" }) =>
      api.listings.boost(id, tier),
    onSuccess: invalidate,
  });
}

export function useReportListing() {
  return useMutation({
    mutationFn: ({ id, reason, details }: { id: string; reason: string; details?: string }) =>
      api.listings.report(id, { reason, details }),
  });
}

"use client";

/**
 * Favorites (saved items): list plus an optimistic toggle with rollback —
 * the heart never waits for the network.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useSession } from "@/hooks/use-session";
import { api } from "@/lib/api-client";

export function useFavorites() {
  const { isAuthenticated } = useSession();
  return useQuery({
    queryKey: ["favorites"],
    queryFn: () => api.favorites.list(),
    enabled: isAuthenticated,
    staleTime: 30_000,
  });
}

/** Returns the set of favorited listing ids (empty for guests). */
export function useFavoriteIds(): Set<string> {
  const { data } = useFavorites();
  return new Set((data ?? []).map((favorite) => favorite.listing.id));
}

export function useToggleFavorite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ listingId, adding }: { listingId: string; adding: boolean }) =>
      adding ? api.favorites.add(listingId) : api.favorites.remove(listingId),
    onMutate: async ({ listingId, adding }) => {
      await queryClient.cancelQueries({ queryKey: ["favorites"] });
      const previous = queryClient.getQueryData<
        Array<{ savedAt: string; listing: { id: string; [key: string]: unknown } }>
      >(["favorites"]);
      queryClient.setQueryData(
        ["favorites"],
        (current: Array<{ savedAt: string; listing: { id: string; [key: string]: unknown } }>) => {
          if (!current) return current;
          return adding
            ? [
                ...current,
                {
                  savedAt: new Date().toISOString(),
                  listing: { id: listingId, __optimistic: true },
                } as (typeof current)[number],
              ]
            : current.filter((favorite) => favorite.listing.id !== listingId);
        },
      );
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(["favorites"], context.previous);
      toast.error("Could not update saved items. Please try again.");
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["favorites"] });
    },
  });
}

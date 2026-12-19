"use client";

import type {
  MeProfile,
  Preferences,
  UpdateMeInput,
  UpdatePreferencesInput,
} from "@opentrove/client";
/**
 * Profile hooks: the current user's `/api/v1/me` record and its mutations
 * (public profile PATCH and preferences PATCH with cache write-through).
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/hooks/use-session";
import { api } from "@/lib/api-client";

export function useMe() {
  const { isAuthenticated } = useSession();
  return useQuery<MeProfile>({
    queryKey: ["me"],
    queryFn: () => api.me.get(),
    enabled: isAuthenticated,
    staleTime: 60_000,
  });
}

export function useUpdateMe() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: UpdateMeInput) => api.me.update(patch),
    onSuccess: (data: MeProfile) => queryClient.setQueryData(["me"], data),
  });
}

export function usePreferencesQuery() {
  const { isAuthenticated } = useSession();
  return useQuery<Preferences>({
    queryKey: ["preferences"],
    queryFn: () => api.me.getPreferences(),
    enabled: isAuthenticated,
    staleTime: 60_000,
  });
}

export function useUpdatePreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: UpdatePreferencesInput) => api.me.updatePreferences(patch),
    onSuccess: (data: Preferences) => queryClient.setQueryData(["preferences"], data),
  });
}

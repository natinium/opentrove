"use client";

/**
 * Conversation hooks: the user's inbox list, active-thread message polling
 * (4 s while open), and send / start mutations.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/hooks/use-session";
import { api } from "@/lib/api-client";

export function useConversations(pollMs = 8000) {
  const { isAuthenticated } = useSession();
  return useQuery({
    queryKey: ["conversations"],
    queryFn: () => api.conversations.list(),
    enabled: isAuthenticated,
    refetchInterval: pollMs,
  });
}

export function useMessages(conversationId: string | null) {
  const { isAuthenticated } = useSession();
  return useQuery({
    queryKey: ["conversations", "messages", conversationId],
    queryFn: () => api.conversations.messages(conversationId as string, { limit: 100 }),
    enabled: isAuthenticated && conversationId !== null,
    refetchInterval: 4000,
  });
}

export function useSendMessage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ conversationId, body }: { conversationId: string; body: string }) =>
      api.conversations.sendMessage(conversationId, { body }),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["conversations", "messages", variables.conversationId],
      });
      queryClient.invalidateQueries({ queryKey: ["conversations"] });
    },
  });
}

export function useStartConversation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ listingId, body }: { listingId: string; body: string }) =>
      api.conversations.create({ listingId, body }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["conversations"] });
    },
  });
}

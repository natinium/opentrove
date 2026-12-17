"use client";

import { MessagesSquare, SendHorizonal } from "lucide-react";
/**
 * Messages tab: a full two-pane inbox — conversation list on the left,
 * live thread on the right with 4 s polling and a composer.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useConversations, useMessages, useSendMessage } from "@/hooks/api/conversations";
import { useSession } from "@/hooks/use-session";
import { initials, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

export function MessagesTab() {
  const { user } = useSession();
  const { data: conversations, isLoading } = useConversations();
  const [activeId, setActiveId] = useState<string | null>(null);
  const active = conversations?.find((conversation) => conversation.id === activeId) ?? null;
  const { data: messages } = useMessages(activeId);
  const sendMessage = useSendMessage();
  const [draft, setDraft] = useState("");

  const send = () => {
    const body = draft.trim();
    if (!body || !activeId) return;
    setDraft("");
    sendMessage.mutate({ conversationId: activeId, body });
  };

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,320px)_1fr] md:gap-4">
      {/* Conversation list */}
      <div className="flex flex-col gap-1.5 rounded-xl border border-border/70 bg-card/60 p-2">
        <p className="px-2 py-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
          Inbox
        </p>
        {isLoading ? (
          Array.from(
            { length: 3 },
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed-count skeleton placeholders
            (_, index) => <Skeleton key={index} className="h-14 rounded-lg" />,
          )
        ) : conversations && conversations.length > 0 ? (
          conversations.map((conversation) => {
            const isActive = conversation.id === activeId;
            return (
              <button
                key={conversation.id}
                type="button"
                onClick={() => setActiveId(conversation.id)}
                aria-current={isActive ? "true" : undefined}
                className={cn(
                  "flex flex-col gap-0.5 rounded-lg p-2.5 text-left transition-colors",
                  isActive ? "bg-primary/10 ring-1 ring-primary/40" : "hover:bg-muted",
                )}
              >
                <span className="line-clamp-1 text-sm font-medium">
                  {conversation.listingTitle}
                </span>
                <span className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span className="font-mono">{conversation.listingPublicId}</span>
                  <span>{timeAgo(conversation.lastMessageAt)}</span>
                </span>
              </button>
            );
          })
        ) : (
          <p className="px-2 pb-2 text-xs text-muted-foreground">
            No conversations yet. Buyers message you from your listings.
          </p>
        )}
      </div>

      {/* Thread */}
      <div className="flex min-h-80 flex-col rounded-xl border border-border/70 bg-card/60">
        {active ? (
          <>
            <div className="border-b border-border/70 px-4 py-2.5">
              <p className="text-sm font-medium">{active.listingTitle}</p>
              <p className="text-[11px] text-muted-foreground">
                Conversation on {active.listingPublicId}
              </p>
            </div>
            <div className="flex flex-1 flex-col-reverse gap-2 overflow-y-auto p-4">
              {[...(messages ?? [])].reverse().map((message) => {
                const mine = message.senderId === user?.id;
                return (
                  <div
                    key={message.id}
                    className={cn("flex", mine ? "justify-end" : "justify-start")}
                  >
                    <div
                      className={cn(
                        "max-w-[80%] rounded-xl px-3 py-1.5 text-xs",
                        mine
                          ? "rounded-br-sm bg-primary text-primary-foreground"
                          : "rounded-bl-sm border border-border bg-card",
                      )}
                    >
                      <p>{message.body}</p>
                      <p
                        className={cn(
                          "mt-0.5 text-right text-[9px]",
                          mine ? "text-primary-foreground/70" : "text-muted-foreground",
                        )}
                      >
                        {timeAgo(message.createdAt)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
            <form
              className="flex items-center gap-2 border-t border-border/70 p-3"
              onSubmit={(event) => {
                event.preventDefault();
                send();
              }}
            >
              <Input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Write a reply…"
                aria-label="Reply"
                maxLength={2000}
              />
              <Button
                type="submit"
                size="icon"
                aria-label="Send reply"
                disabled={!draft.trim() || sendMessage.isPending}
                className="royal-gradient border-0 text-primary-foreground"
              >
                <SendHorizonal aria-hidden="true" className="size-4" />
              </Button>
            </form>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
            <MessagesSquare aria-hidden="true" className="size-8 text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">
              Select a conversation{conversations && conversations.length > 0 ? "" : " — none yet"}.
            </p>
            {conversations && conversations.length > 0 ? (
              <p className="text-xs text-muted-foreground">
                {initials(user?.name ?? "")} pick a thread to start replying.
              </p>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}

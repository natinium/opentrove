"use client";

import { LogIn, MessageSquare, SendHorizonal } from "lucide-react";
import Link from "next/link";
/**
 * Direct chat panel: real DB-backed thread via the conversations API with
 * 4 s polling while open, quick-reply chips, and a message composer. Guests
 * get a sign-in prompt; the seller's own listing shows a note instead of a
 * composer. `initialOffer` prefills an opening offer.
 */
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useMessages, useSendMessage, useStartConversation } from "@/hooks/api/conversations";
import { useSession } from "@/hooks/use-session";
import { initials, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

const QUICK_REPLIES = ["Is this still available?", "Accept an offer?", "Can I inspect today?"];

export function ChatPanel({
  listingId,
  listingTitle,
  sellerId,
  sellerName,
  sellerAvatarBg,
  initialOffer,
  onOfferUsed,
}: Readonly<{
  listingId: string;
  listingTitle: string;
  sellerId: string;
  sellerName: string;
  sellerAvatarBg: string;
  initialOffer?: string;
  onOfferUsed?: () => void;
}>) {
  const { user, isAuthenticated } = useSession();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const startConversation = useStartConversation();
  const sendMessage = useSendMessage();
  const { data: messages } = useMessages(conversationId);
  const scrollRef = useRef<HTMLDivElement>(null);

  const isOwnListing = user?.id === sellerId;

  useEffect(() => {
    if (initialOffer) {
      setDraft(initialOffer);
      onOfferUsed?.();
    }
  }, [initialOffer, onOfferUsed]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, []);

  const send = async (body: string) => {
    const trimmed = body.trim();
    if (!trimmed || !isAuthenticated) return;
    if (conversationId) {
      await sendMessage.mutateAsync({ conversationId, body: trimmed });
    } else {
      const result = await startConversation.mutateAsync({ listingId, body: trimmed });
      setConversationId(result.conversation.id);
    }
    setDraft("");
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 font-display text-base">
          <MessageSquare aria-hidden="true" className="size-4 text-primary" />
          Message {sellerName}
        </CardTitle>
        <p className="line-clamp-1 text-xs text-muted-foreground">Re: {listingTitle}</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {!isAuthenticated ? (
          <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border p-4 text-center">
            <p className="text-sm text-muted-foreground">
              Sign in to chat with {sellerName.split(" ")[0]} about this listing.
            </p>
            <Button asChild size="sm" variant="outline">
              <Link href="/auth/sign-in">
                <LogIn aria-hidden="true" className="size-3.5" />
                Sign In to Chat
              </Link>
            </Button>
          </div>
        ) : isOwnListing ? (
          <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border p-4 text-center">
            <p className="text-sm text-muted-foreground">
              This is your listing. Buyer messages arrive in your inbox.
            </p>
            <Button asChild size="sm" variant="outline">
              <Link href="/profile?tab=messages">Open Messages</Link>
            </Button>
          </div>
        ) : (
          <>
            {conversationId ? (
              <div
                ref={scrollRef}
                className="flex max-h-64 flex-col gap-2 overflow-y-auto rounded-lg bg-muted/40 p-3"
              >
                {(messages ?? []).map((message) => {
                  const mine = message.senderId === user?.id;
                  return (
                    <div
                      key={message.id}
                      className={cn("flex items-end gap-2", mine && "flex-row-reverse")}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "flex size-6 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white",
                          mine ? "bg-primary" : sellerAvatarBg,
                        )}
                      >
                        {mine ? initials(user?.name ?? "You") : initials(sellerName)}
                      </span>
                      <div
                        className={cn(
                          "max-w-[80%] rounded-xl px-3 py-1.5 text-xs",
                          mine
                            ? "rounded-br-sm bg-primary text-primary-foreground"
                            : "rounded-bl-sm bg-card border border-border",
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
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {QUICK_REPLIES.map((reply) => (
                  <button
                    key={reply}
                    type="button"
                    onClick={() => setDraft(reply)}
                    className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                  >
                    {reply}
                  </button>
                ))}
              </div>
            )}

            <form
              className="flex items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void send(draft);
              }}
            >
              <Input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Write a message…"
                aria-label="Message to seller"
                maxLength={2000}
              />
              <Button
                type="submit"
                size="icon"
                aria-label="Send message"
                disabled={!draft.trim() || startConversation.isPending || sendMessage.isPending}
                className="royal-gradient border-0 text-primary-foreground"
              >
                <SendHorizonal aria-hidden="true" className="size-4" />
              </Button>
            </form>
            {startConversation.isError || sendMessage.isError ? (
              <p role="alert" className="text-xs text-destructive">
                Message failed to send. Please try again.
              </p>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}

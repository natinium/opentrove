"use client";

import { useForm } from "@tanstack/react-form";
import { Flag } from "lucide-react";
/**
 * Report Ad modal: TanStack Form v1 + Zod v4 over the report endpoint
 * (`POST /api/v1/listings/[id]/report`).
 */
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useReportListing } from "@/hooks/api/listings";
import { useSession } from "@/hooks/use-session";

const reportSchema = z.object({
  reason: z.enum([
    "Scam or fraud",
    "Counterfeit item",
    "Prohibited item",
    "Misleading description",
    "Spam or duplicate",
    "Other",
  ]),
  details: z.string().trim().max(1000).optional(),
});

type ReportValues = z.infer<typeof reportSchema>;

export function ReportDialog({
  listingId,
  publicId,
}: Readonly<{ listingId: string; publicId: string }>) {
  const [open, setOpen] = useState(false);
  const report = useReportListing();
  const { isAuthenticated } = useSession();

  const form = useForm({
    defaultValues: { reason: "Scam or fraud", details: "" } as ReportValues,
    validators: { onSubmit: reportSchema },
    onSubmit: async ({ value }) => {
      try {
        await report.mutateAsync({ id: listingId, reason: value.reason, details: value.details });
        toast.success(`Report submitted for ${publicId}. Our moderators will review it.`);
        setOpen(false);
        form.reset();
      } catch {
        toast.error("Report failed to submit. Please try again.");
      }
    },
  });

  if (!isAuthenticated) {
    return (
      <Button variant="outline" size="sm" className="text-muted-foreground" disabled>
        <Flag aria-hidden="true" className="size-3.5" />
        Sign in to report
      </Button>
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="text-muted-foreground">
          <Flag aria-hidden="true" className="size-3.5" />
          Report Ad
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">Report {publicId}</DialogTitle>
          <DialogDescription>
            Tell our moderators what is wrong with this listing. False reports affect reporter trust
            scores.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <form.Field name="reason">
            {(field) => (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="report-reason">Reason</Label>
                <Select
                  value={field.state.value}
                  onValueChange={(value) => field.handleChange(value as ReportValues["reason"])}
                >
                  <SelectTrigger id="report-reason" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {reportSchema.shape.reason.options.map((option) => (
                      <SelectItem key={option} value={option}>
                        {option}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </form.Field>

          <form.Field name="details">
            {(field) => (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="report-details">Details (optional)</Label>
                <Textarea
                  id="report-details"
                  value={field.state.value}
                  onChange={(event) => field.handleChange(event.target.value)}
                  placeholder="What happened? Any evidence helps."
                  rows={4}
                />
                {field.state.meta.errors.length > 0 ? (
                  <p role="alert" className="text-xs text-destructive">
                    {field.state.meta.errors[0]?.message}
                  </p>
                ) : null}
              </div>
            )}
          </form.Field>

          <Button
            type="submit"
            disabled={report.isPending}
            variant="destructive"
            className="ml-auto"
          >
            <Flag aria-hidden="true" className="size-4" />
            {report.isPending ? "Submitting…" : "Submit Report"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

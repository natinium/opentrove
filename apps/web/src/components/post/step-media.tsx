"use client";

/**
 * Wizard step 2 — media & description: direct-to-Vercel-Blob multi-image
 * uploader (with the local sample fallback) and the description, wired to
 * the persisted draft store.
 */
import { useForm } from "@tanstack/react-form";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ImageUploader } from "@/components/post/image-uploader";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { stepTwoSchema } from "@/lib/post-wizard-validation";
import { useDraftListingStore } from "@/stores/draft-listing-store";

export function StepMedia() {
  const draft = useDraftListingStore();

  const form = useForm({
    defaultValues: { description: draft.description },
    validators: { onSubmit: stepTwoSchema },
    onSubmit: async ({ value }) => {
      draft.setField("description", value.description);
      draft.setStep(3);
    },
  });

  return (
    <form
      className="flex flex-col gap-4"
      data-testid="post-step-media"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label>Photos</Label>
        <ImageUploader
          images={draft.images}
          onAdd={(images) => draft.addImages(images)}
          onRemove={(url) => draft.removeImage(url)}
          onReorder={(url, direction) => draft.reorderImage(url, direction)}
        />
      </div>

      <form.Field name="description">
        {(field) => (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="wizard-description">Description</Label>
            <Textarea
              id="wizard-description"
              rows={6}
              placeholder="Condition, history, what is included, meetup or shipping…"
              value={field.state.value}
              onChange={(event) => field.handleChange(event.target.value)}
              onBlur={field.handleBlur}
            />
            <p className="text-[11px] text-muted-foreground">
              Trust engine scans the text — honest, specific descriptions score higher.
            </p>
            {field.state.meta.errors.length > 0 ? (
              <p role="alert" className="text-xs text-destructive">
                {field.state.meta.errors[0]?.message}
              </p>
            ) : null}
          </div>
        )}
      </form.Field>

      <div className="ml-auto flex gap-2">
        <Button type="button" variant="outline" onClick={() => draft.setStep(1)}>
          <ChevronLeft aria-hidden="true" className="size-4" />
          Back
        </Button>
        <Button type="submit" className="royal-gradient border-0 text-primary-foreground">
          Continue
          <ChevronRight aria-hidden="true" className="size-4" />
        </Button>
      </div>
    </form>
  );
}

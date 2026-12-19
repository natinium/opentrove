"use client";

/**
 * Settings Configurator: appearance & localization (theme, currency,
 * default city, search radius), privacy & notification switches, the
 * public profile form (TanStack Form + Zod), and the Developer API keys
 * panel with one-time `ot_` secret copy.
 */
import { useForm } from "@tanstack/react-form";
import { Moon, Palette, ShieldCheck, Sun, UserRound } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { ApiKeysPanel } from "@/components/account/api-keys-panel";
import { McpConnectCard } from "@/components/account/mcp-connect-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useLocations } from "@/hooks/api/catalog";
import { useMe, useUpdateMe, useUpdatePreferences } from "@/hooks/api/me";
import { usePreferences } from "@/hooks/use-preferences";
import { CURRENCIES } from "@/lib/site";
import { cn } from "@/lib/utils";

const profileSchema = z.object({
  name: z.string().trim().min(2, "Enter a display name").max(80),
  locationCity: z.string().trim().max(80),
  phone: z
    .string()
    .trim()
    .max(20)
    .regex(/^$|^\+?[0-9 ()-]+$/, "Phone can only contain digits and + ( ) -"),
  bio: z.string().trim().max(280),
});

function SettingsRow({
  title,
  description,
  children,
}: Readonly<{ title: string; description: string; children: React.ReactNode }>) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <div className="min-w-0">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      {children}
    </div>
  );
}

export function SettingsView() {
  const { data: me } = useMe();
  const { data: locations } = useLocations();
  const { theme, currency, compactCards, setCurrency, setTheme, setCompactCards, save, isSaving } =
    usePreferences();
  const updatePreferences = useUpdatePreferences();
  const updateMe = useUpdateMe();

  // Server-backed preferences (nullable until the first save).
  const preferences = me?.preferences ?? null;

  const profileForm = useForm({
    defaultValues: {
      name: me?.name ?? "",
      locationCity: me?.locationCity ?? "",
      phone: me?.phone ?? "",
      bio: me?.bio ?? "",
    },
    validators: { onSubmit: profileSchema },
    onSubmit: async ({ value }) => {
      try {
        await updateMe.mutateAsync({
          name: value.name,
          locationCity: value.locationCity || undefined,
          phone: value.phone || undefined,
          bio: value.bio || undefined,
        });
        toast.success("Public profile updated");
      } catch {
        toast.error("Could not update your profile.");
      }
    },
  });

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">
          Appearance, privacy, public profile, and developer keys — synced to your account.
        </p>
      </div>

      {/* Appearance & Localization */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 font-display">
            <Palette aria-hidden="true" className="size-4 text-primary" />
            Appearance &amp; Localization
          </CardTitle>
          <CardDescription>Theme, display currency, home city, and search radius.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col divide-y divide-border/60">
          <SettingsRow
            title="Deep Nebula dark mode"
            description="Deep-space palette with aurora accents."
          >
            <Button
              variant="outline"
              size="sm"
              aria-pressed={theme === "dark"}
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              {theme === "dark" ? (
                <>
                  <Moon aria-hidden="true" className="size-3.5" />
                  Dark
                </>
              ) : (
                <>
                  <Sun aria-hidden="true" className="size-3.5" />
                  Light
                </>
              )}
            </Button>
          </SettingsRow>
          <SettingsRow
            title="Display currency"
            description="Prices convert live across the storefront."
          >
            <Select
              value={currency}
              onValueChange={(value) => setCurrency(value as (typeof CURRENCIES)[number])}
            >
              <SelectTrigger size="sm" className="w-24" aria-label="Display currency">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CURRENCIES.map((code) => (
                  <SelectItem key={code} value={code}>
                    {code}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingsRow>
          <SettingsRow title="Default city" description="Where your searches and feed start.">
            <Select
              value={preferences?.defaultLocation ?? ""}
              onValueChange={(value) => {
                updatePreferences.mutate(
                  { defaultLocation: value },
                  { onSuccess: () => toast.success("Default city saved") },
                );
              }}
            >
              <SelectTrigger size="sm" className="w-44" aria-label="Default city">
                <SelectValue placeholder="Not set" />
              </SelectTrigger>
              <SelectContent>
                {(locations ?? []).map((location) => (
                  <SelectItem key={location.id} value={location.name}>
                    {location.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingsRow>
          <div className="py-2.5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Search radius</p>
                <p className="text-xs text-muted-foreground">
                  How far from your default city to browse.
                </p>
              </div>
              <span className="font-display text-sm font-bold text-primary">
                {preferences?.searchRadiusKm ?? 25} km
              </span>
            </div>
            <Slider
              className="mt-3"
              defaultValue={[preferences?.searchRadiusKm ?? 25]}
              min={5}
              max={100}
              step={5}
              onValueCommit={(value) => {
                updatePreferences.mutate(
                  { searchRadiusKm: value[0] ?? 25 },
                  { onSuccess: () => toast.success("Search radius saved") },
                );
              }}
            />
          </div>
        </CardContent>
      </Card>

      {/* Privacy & Notifications */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 font-display">
            <ShieldCheck aria-hidden="true" className="size-4 text-primary" />
            Privacy &amp; Notifications
          </CardTitle>
          <CardDescription>
            Saved to <code className="font-mono text-[11px]">user_preferences</code> via PATCH
            /api/v1/me/preferences.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col divide-y divide-border/60">
          {(
            [
              {
                key: "maskPhone",
                title: "Hide phone until chat confirmed",
                description: "Your number stays off listing pages (Reveal Phone is disabled).",
              },
              {
                key: "escrowDefault",
                title: "Prefer escrow-protected deals",
                description: "Escrow beta flows become the default in checkout.",
              },
              {
                key: "priceAlerts",
                title: "Saved item price-drop alerts",
                description: "Get notified when favorites drop in price.",
              },
              {
                key: "compactCards",
                title: "Dense marketplace grid",
                description: "Compact card density across browse results.",
              },
            ] as const
          ).map((row) => (
            <SettingsRow key={row.key} title={row.title} description={row.description}>
              <Switch
                aria-label={row.title}
                checked={
                  row.key === "compactCards" ? compactCards : Boolean(preferences?.[row.key])
                }
                onCheckedChange={(checked) => {
                  if (row.key === "compactCards") {
                    setCompactCards(checked);
                    return;
                  }
                  save({ [row.key]: checked });
                }}
              />
            </SettingsRow>
          ))}
          {isSaving ? <p className="pt-2 text-[11px] text-muted-foreground">Saving…</p> : null}
        </CardContent>
      </Card>

      {/* Public profile form */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 font-display">
            <UserRound aria-hidden="true" className="size-4 text-primary" />
            Public Profile
          </CardTitle>
          <CardDescription>How buyers see you across listings and chat.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              void profileForm.handleSubmit();
            }}
          >
            <profileForm.Field name="name">
              {(field) => (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="profile-name">Display name</Label>
                  <Input
                    id="profile-name"
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value)}
                    onBlur={field.handleBlur}
                  />
                  {field.state.meta.errors.length > 0 ? (
                    <p role="alert" className="text-xs text-destructive">
                      {field.state.meta.errors[0]?.message}
                    </p>
                  ) : null}
                </div>
              )}
            </profileForm.Field>
            <profileForm.Field name="locationCity">
              {(field) => (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="profile-city">Home city</Label>
                  <Input
                    id="profile-city"
                    placeholder="Addis Ababa"
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value)}
                    onBlur={field.handleBlur}
                  />
                </div>
              )}
            </profileForm.Field>
            <profileForm.Field name="phone">
              {(field) => (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="profile-phone">Phone</Label>
                  <Input
                    id="profile-phone"
                    type="tel"
                    placeholder="+251 91 234 5678"
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value)}
                    onBlur={field.handleBlur}
                  />
                  {field.state.meta.errors.length > 0 ? (
                    <p role="alert" className="text-xs text-destructive">
                      {field.state.meta.errors[0]?.message}
                    </p>
                  ) : null}
                </div>
              )}
            </profileForm.Field>
            <profileForm.Field name="bio">
              {(field) => (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="profile-bio">Bio</Label>
                  <Textarea
                    id="profile-bio"
                    rows={3}
                    placeholder="Meetups in Bole. Cash or Telebirr."
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value)}
                    onBlur={field.handleBlur}
                  />
                </div>
              )}
            </profileForm.Field>
            <div className={cn("sm:col-span-2")}>
              <Button
                type="submit"
                disabled={updateMe.isPending}
                className="royal-gradient border-0 text-primary-foreground"
              >
                Save Profile
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Separator />

      {/* Developer & MCP API keys */}
      <ApiKeysPanel />

      {/* Connect AI agents to the dual-role MCP server */}
      <McpConnectCard />
    </div>
  );
}

"use client";

/**
 * OpenTrove Brand Kit:
 * 1. Deep Nebula poster with clickable HEX swatch pills (copies to the
 *    clipboard with a sonner toast).
 * 2. Gradient lockups (Royal Cobalt x Neon Cyan, Deep Nebula x Violet,
 *    Aurora Emerald, Clean Light UI).
 * 3. Light UI token sheet + Space Grotesk / Geist / Geist Mono specimen.
 * 4. Live interactive shadcn/ui component matrix with theme switcher.
 */
import { Check, Copy, Gem } from "lucide-react";
import { toast } from "sonner";
import { OpenTroveLogo } from "@/components/brand/opentrove-logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

const POSTER_SWATCHES = [
  { name: "Deep Nebula", hex: "#000008" },
  { name: "Nebula Card", hex: "#080523" },
  { name: "Amethyst", hex: "#7548D2" },
  { name: "Aurora Indigo", hex: "#4F46E5" },
  { name: "Royal Cobalt", hex: "#261598" },
  { name: "Cobalt Deep", hex: "#010094" },
  { name: "Periwinkle Mist", hex: "#C7D2FE" },
] as const;

const LIGHT_SWATCHES = [
  { name: "Clean Canvas", hex: "#F7F8FC" },
  { name: "White Card", hex: "#FFFFFF" },
  { name: "Slate Border", hex: "#E2E8F0" },
  { name: "Slate Ink", hex: "#4C5578" },
  { name: "Ink", hex: "#09090B" },
] as const;

const GRADIENTS = [
  {
    name: "Royal Cobalt x Neon Cyan",
    className: "royal-gradient",
    description: "Primary CTA surfaces and brand fills.",
  },
  {
    name: "Deep Nebula x Violet",
    className: "nebula-gradient",
    description: "Hero panels and dark surfaces.",
  },
  {
    name: "Aurora Emerald",
    className: "aurora-gradient",
    description: "Highlights, announcement strips, badges.",
  },
  {
    name: "Clean Light UI",
    className: "bg-background border border-border",
    description: "The light theme canvas with token borders.",
  },
] as const;

const TYPE_SPECIMEN = [
  {
    label: "Space Grotesk (display)",
    className: "font-display text-3xl font-bold",
    sample: "OpenTrove — Local commerce, refined.",
  },
  {
    label: "Geist (sans)",
    className: "font-sans text-base",
    sample: "Buy and sell with verified neighbors. Escrow-ready deals and live currency.",
  },
  {
    label: "Geist Mono",
    className: "font-mono text-sm",
    sample: "AD-4821 · ETB 57.50 / USD · 25 km",
  },
] as const;

function copyHex(hex: string) {
  void navigator.clipboard?.writeText(hex).then(() => {
    toast.success(`Copied ${hex} to clipboard`);
  });
}

function SwatchPill({
  name,
  hex,
  onDark = false,
}: Readonly<{ name: string; hex: string; onDark?: boolean }>) {
  return (
    <button
      type="button"
      onClick={() => copyHex(hex)}
      className="group flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-white/80 transition-colors hover:border-white/40"
    >
      <span
        aria-hidden="true"
        className="size-3.5 rounded-full border border-white/25"
        style={{ background: hex }}
      />
      <span className={onDark ? "text-white/80" : undefined}>{name}</span>
      <span className="font-mono text-[10px] opacity-70">{hex}</span>
      <Copy
        aria-hidden="true"
        className="size-3 opacity-0 transition-opacity group-hover:opacity-80"
      />
    </button>
  );
}

export function BrandKitView() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-10 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">OpenTrove Brand Kit</h1>
          <p className="text-sm text-muted-foreground">
            Deep Nebula / Royal Cobalt — the open-source design system.
          </p>
        </div>
        <ThemeToggle />
      </header>

      {/* 1. Deep Nebula poster */}
      <section aria-label="Poster and palette">
        <div className="nebula-gradient nebula-stars flex flex-col gap-6 rounded-2xl border border-border/40 p-6 md:p-10">
          <div className="flex items-center gap-3">
            <OpenTroveLogo className="size-14" />
            <div>
              <p className="font-display text-2xl font-bold text-white">opentrove</p>
              <p className="text-xs text-white/60">Open-source local commerce, refined.</p>
            </div>
          </div>
          <h2 className="font-display max-w-2xl text-3xl leading-tight font-bold text-white md:text-4xl">
            The Deep Nebula poster
          </h2>
          <div className="flex flex-wrap gap-2">
            {POSTER_SWATCHES.map((swatch) => (
              <SwatchPill key={swatch.hex} name={swatch.name} hex={swatch.hex} onDark />
            ))}
          </div>
        </div>
      </section>

      {/* 2. Gradient lockups */}
      <section aria-label="Gradient lockups">
        <h2 className="font-display text-xl font-semibold">Gradient lockups</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {GRADIENTS.map((gradient) => (
            <div key={gradient.name} className="overflow-hidden rounded-xl border border-border/70">
              <div className={`nebula-stars flex h-28 items-end p-3 ${gradient.className}`}>
                <span className="rounded-md bg-black/30 px-2 py-1 font-mono text-[10px] text-white/90 backdrop-blur">
                  {gradient.name}
                </span>
              </div>
              <p className="bg-card p-3 text-xs text-muted-foreground">{gradient.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Light UI tokens + typography specimen */}
      <section aria-label="Tokens and typography" className="grid gap-6 lg:grid-cols-2">
        <div>
          <h2 className="font-display mb-3 text-xl font-semibold">Light UI token sheet</h2>
          <Card>
            <CardContent className="flex flex-col gap-2">
              {LIGHT_SWATCHES.map((swatch) => (
                <div key={swatch.hex} className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="size-5 shrink-0 rounded-md border border-border"
                    style={{ background: swatch.hex }}
                  />
                  <span className="text-xs text-muted-foreground">{swatch.name}</span>
                  <span className="ml-auto font-mono text-xs text-foreground/70">{swatch.hex}</span>
                  <button
                    type="button"
                    aria-label={`Copy ${swatch.hex}`}
                    onClick={() => copyHex(swatch.hex)}
                  >
                    <Copy
                      aria-hidden="true"
                      className="size-3.5 text-muted-foreground transition-colors hover:text-foreground"
                    />
                  </button>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
        <div>
          <h2 className="font-display mb-3 text-xl font-semibold">Typography specimen</h2>
          <Card>
            <CardContent className="flex flex-col gap-5">
              {TYPE_SPECIMEN.map((entry) => (
                <div key={entry.label} className="flex flex-col gap-1">
                  <p className="text-[10px] tracking-wide text-muted-foreground uppercase">
                    {entry.label}
                  </p>
                  <p className={entry.className}>{entry.sample}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </section>

      {/* 4. Live component matrix */}
      <section aria-label="Component matrix">
        <h2 className="font-display mb-3 text-xl font-semibold">Component matrix</h2>
        <Card>
          <CardHeader>
            <CardTitle className="font-display">shadcn/ui on OpenTrove tokens</CardTitle>
            <CardDescription>
              Live primitives — flip the theme in the header to compare palettes.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center gap-2">
              <Button>Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="destructive">Destructive</Button>
              <Badge>Badge</Badge>
              <Badge variant="secondary">Secondary</Badge>
              <Badge variant="outline">Outline</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <span className="flex items-center gap-2 text-sm">
                <Switch size="sm" defaultChecked /> Switch
              </span>
              <span className="flex items-center gap-2 text-sm">
                <Checkbox defaultChecked /> Checkbox
              </span>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="outline" size="sm">
                      Tooltip
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Nebula-grade tooltips</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
            <Tabs defaultValue="nebula">
              <TabsList>
                <TabsTrigger value="nebula">Nebula</TabsTrigger>
                <TabsTrigger value="royal">Royal</TabsTrigger>
              </TabsList>
              <TabsContent value="nebula" className="text-sm text-muted-foreground">
                Faceted surfaces over deep space — the default dark identity.
              </TabsContent>
              <TabsContent value="royal" className="text-sm text-muted-foreground">
                Royal Cobalt for actions — high-contrast and accessible.
              </TabsContent>
            </Tabs>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="brand-input">Input</Label>
                <Input id="brand-input" placeholder="Search MacBook…" />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="brand-select">Select</Label>
                <Select defaultValue="etb">
                  <SelectTrigger id="brand-select" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="usd">USD — US Dollar</SelectItem>
                    <SelectItem value="etb">ETB — Ethiopian Birr</SelectItem>
                    <SelectItem value="eur">EUR — Euro</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="brand-textarea">Textarea</Label>
              <Textarea id="brand-textarea" placeholder="Describe your item…" rows={3} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="brand-slider">Search radius (km)</Label>
              <Slider id="brand-slider" defaultValue={[25]} max={100} min={5} step={5} />
            </div>
            <Separator />
            <div className="flex items-center gap-4">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-8 w-24 rounded-full" />
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <Check aria-hidden="true" className="size-3 text-emerald-500" />
                tokens verified
              </span>
              <Gem aria-hidden="true" className="ml-auto size-4 text-primary" />
            </div>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

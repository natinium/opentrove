"use client";

import { useForm } from "@tanstack/react-form";
import { UserPlus } from "lucide-react";
/**
 * Sign up: TanStack Form v1 + Zod v4 with a live password-strength bar.
 * Fields: full name, primary city, phone, email, password.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { z } from "zod";
import { AuthPanel } from "@/components/auth/auth-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useLocations } from "@/hooks/api/catalog";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

const signUpSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name").max(80),
  locationCity: z.string().min(1, "Pick your primary city"),
  phone: z
    .string()
    .trim()
    .min(9, "Enter a valid phone number")
    .max(20)
    .regex(/^\+?[0-9 ()-]+$/, "Phone can only contain digits and + ( ) -"),
  email: z.string().email("Enter a valid email"),
  password: z.string().min(8, "Use at least 8 characters").max(72),
});

type SignUpValues = z.infer<typeof signUpSchema>;

/** 0-4 password strength score. */
function passwordStrength(password: string): number {
  if (password.length === 0) return 0;
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score += 1;
  return score;
}

const STRENGTH_LABELS = ["Too short", "Weak", "Fair", "Strong", "Excellent"];

export function SignUpView() {
  const router = useRouter();
  const { data: locations } = useLocations();

  const form = useForm({
    defaultValues: {
      name: "",
      locationCity: "",
      phone: "",
      email: "",
      password: "",
    } as SignUpValues,
    validators: { onSubmit: signUpSchema },
    onSubmit: async ({ value }) => {
      const { error } = await authClient.signUp.email({
        name: value.name,
        email: value.email,
        password: value.password,
        locationCity: value.locationCity,
        phone: value.phone,
      });
      if (error) {
        toast.error(error.message || "Sign up failed.");
        return;
      }
      toast.success("Welcome to opentrove");
      router.push("/explore");
      router.refresh();
    },
  });

  return (
    <div className="grid min-h-dvh md:grid-cols-12">
      <div className="md:col-span-5">
        <AuthPanel />
      </div>

      <main className="flex items-center justify-center px-4 py-12 md:col-span-7">
        <div className="w-full max-w-md">
          <h1 className="font-display text-2xl font-bold tracking-tight">Create your account</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Already registered?{" "}
            <Link href="/auth/sign-in" className="font-medium text-primary hover:underline">
              Sign in
            </Link>
          </p>

          <form
            className="mt-6 flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void form.handleSubmit();
            }}
          >
            <form.Field name="name">
              {(field) => (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="sign-up-name">Full name</Label>
                  <Input
                    id="sign-up-name"
                    autoComplete="name"
                    placeholder="Abebe Bikila"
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
            </form.Field>

            <form.Field name="locationCity">
              {(field) => (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="sign-up-city">Primary city</Label>
                  <Select
                    value={field.state.value || undefined}
                    onValueChange={(value) => field.handleChange(value)}
                  >
                    <SelectTrigger id="sign-up-city" className="w-full">
                      <SelectValue placeholder="Select your city" />
                    </SelectTrigger>
                    <SelectContent>
                      {(locations ?? []).map((location) => (
                        <SelectItem key={location.id} value={location.name}>
                          {location.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {field.state.meta.errors.length > 0 ? (
                    <p role="alert" className="text-xs text-destructive">
                      {field.state.meta.errors[0]?.message}
                    </p>
                  ) : null}
                </div>
              )}
            </form.Field>

            <form.Field name="phone">
              {(field) => (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="sign-up-phone">Phone</Label>
                  <Input
                    id="sign-up-phone"
                    type="tel"
                    autoComplete="tel"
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
            </form.Field>

            <form.Field name="email">
              {(field) => (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="sign-up-email">Email</Label>
                  <Input
                    id="sign-up-email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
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
            </form.Field>

            <form.Field name="password">
              {(field) => {
                const strength = passwordStrength(field.state.value);
                return (
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="sign-up-password">Password</Label>
                    <Input
                      id="sign-up-password"
                      type="password"
                      autoComplete="new-password"
                      placeholder="At least 8 characters"
                      value={field.state.value}
                      onChange={(event) => field.handleChange(event.target.value)}
                      onBlur={field.handleBlur}
                    />
                    <div className="flex items-center gap-2">
                      <div className="flex h-1.5 flex-1 gap-1">
                        {[0, 1, 2, 3].map((bar) => (
                          <span
                            key={bar}
                            aria-hidden="true"
                            className={cn(
                              "flex-1 rounded-full transition-colors",
                              bar < strength
                                ? strength <= 1
                                  ? "bg-rose-500"
                                  : strength === 2
                                    ? "bg-amber-400"
                                    : "bg-emerald-500"
                                : "bg-muted",
                            )}
                          />
                        ))}
                      </div>
                      <span className="w-16 text-right text-[10px] text-muted-foreground">
                        {field.state.value ? STRENGTH_LABELS[strength] : ""}
                      </span>
                    </div>
                    {field.state.meta.errors.length > 0 ? (
                      <p role="alert" className="text-xs text-destructive">
                        {field.state.meta.errors[0]?.message}
                      </p>
                    ) : null}
                  </div>
                );
              }}
            </form.Field>

            <Button type="submit" className="royal-gradient border-0 text-primary-foreground">
              <UserPlus aria-hidden="true" className="size-4" />
              Create Account
            </Button>
          </form>

          <p className="mt-4 text-center text-[11px] text-muted-foreground">
            By creating an account you agree to trade fairly and honestly — trust scores remember.
          </p>
        </div>
      </main>
    </div>
  );
}

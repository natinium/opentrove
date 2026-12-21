"use client";

import { useForm } from "@tanstack/react-form";
import { Loader2, LogIn, Smartphone } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
/**
 * Sign in: Email & Password tab plus a Phone OTP tab (Better Auth
 * `phoneNumber` client), plus one-click demo logins in demo mode.
 */
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { AuthPanel } from "@/components/auth/auth-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { authClient } from "@/lib/auth-client";
import { DEMO_LOGIN_PASSWORD, SHOW_DEMO_LOGIN } from "@/lib/site";

const DEMO_ACCOUNTS = [
  { label: "Elena (SF)", email: "elena.vance@opentrove.dev" },
  { label: "Dawit (Addis)", email: "dawit.bekele@opentrove.dev" },
  { label: "Demo Admin", email: "admin@opentrove.dev" },
] as const;

const passwordSchema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

const otpSchema = z.object({
  phoneNumber: z.string().min(9, "Enter a valid phone number").max(20),
  password: z.string().min(8, "Enter your password"),
});

export function SignInView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next") ?? "/explore";
  const [signingIn, setSigningIn] = useState(false);

  const finish = () => {
    router.push(next);
    router.refresh();
  };

  const emailForm = useForm({
    defaultValues: { email: "", password: "" },
    validators: { onSubmit: passwordSchema },
    onSubmit: async ({ value }) => {
      setSigningIn(true);
      const { error } = await authClient.signIn.email({
        email: value.email,
        password: value.password,
      });
      setSigningIn(false);
      if (error) {
        toast.error(error.message || "Sign in failed. Check your credentials.");
        return;
      }
      toast.success("Welcome back");
      finish();
    },
  });

  const otpForm = useForm({
    defaultValues: { phoneNumber: "", password: "" },
    validators: { onSubmit: otpSchema },
    onSubmit: async ({ value }) => {
      setSigningIn(true);
      const { error } = await authClient.signIn.phoneNumber({
        phoneNumber: value.phoneNumber,
        password: value.password,
      });
      setSigningIn(false);
      if (error) {
        toast.error(error.message || "Phone sign-in failed.");
        return;
      }
      toast.success("Welcome back");
      finish();
    },
  });

  const demoLogin = async (email: string) => {
    setSigningIn(true);
    const { error } = await authClient.signIn.email({
      email,
      password: DEMO_LOGIN_PASSWORD,
    });
    setSigningIn(false);
    if (error) {
      toast.error(error.message || "Demo login failed.");
      return;
    }
    toast.success("Signed in with a demo account");
    finish();
  };

  return (
    <div className="grid min-h-dvh md:grid-cols-12">
      <div className="md:col-span-5">
        <AuthPanel />
      </div>

      <main className="flex items-center justify-center px-4 py-12 md:col-span-7">
        <div className="w-full max-w-md">
          <h1 className="font-display text-2xl font-bold tracking-tight">Sign in to opentrove</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            New here?{" "}
            <Link href="/auth/sign-up" className="font-medium text-primary hover:underline">
              Create an account
            </Link>
          </p>

          <Tabs defaultValue="email" className="mt-6">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="email">Email &amp; Password</TabsTrigger>
              <TabsTrigger value="phone">Phone</TabsTrigger>
            </TabsList>

            <TabsContent value="email" className="mt-4">
              <form
                className="flex flex-col gap-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  void emailForm.handleSubmit();
                }}
              >
                <emailForm.Field name="email">
                  {(field) => (
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="sign-in-email">Email</Label>
                      <Input
                        id="sign-in-email"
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
                </emailForm.Field>
                <emailForm.Field name="password">
                  {(field) => (
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="sign-in-password">Password</Label>
                      <Input
                        id="sign-in-password"
                        type="password"
                        autoComplete="current-password"
                        placeholder="••••••••"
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
                </emailForm.Field>
                <Button
                  type="submit"
                  disabled={signingIn}
                  className="royal-gradient border-0 text-primary-foreground"
                >
                  {signingIn ? (
                    <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                  ) : (
                    <LogIn aria-hidden="true" className="size-4" />
                  )}
                  Sign In
                </Button>
              </form>
            </TabsContent>

            <TabsContent value="phone" className="mt-4">
              <form
                className="flex flex-col gap-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  void otpForm.handleSubmit();
                }}
              >
                <otpForm.Field name="phoneNumber">
                  {(field) => (
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="sign-in-phone">Phone number</Label>
                      <div className="flex gap-2">
                        <Input
                          id="sign-in-phone"
                          type="tel"
                          autoComplete="tel"
                          placeholder="+251 91 234 5678"
                          value={field.state.value}
                          onChange={(event) => field.handleChange(event.target.value)}
                          onBlur={field.handleBlur}
                        />
                      </div>
                      {field.state.meta.errors.length > 0 ? (
                        <p role="alert" className="text-xs text-destructive">
                          {field.state.meta.errors[0]?.message}
                        </p>
                      ) : null}
                    </div>
                  )}
                </otpForm.Field>
                <otpForm.Field name="password">
                  {(field) => (
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="phone-password">Password</Label>
                      <Input
                        id="phone-password"
                        type="password"
                        autoComplete="current-password"
                        placeholder="••••••••"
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
                </otpForm.Field>
                <Button
                  type="submit"
                  disabled={signingIn}
                  className="royal-gradient border-0 text-primary-foreground"
                >
                  {signingIn ? (
                    <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                  ) : (
                    <Smartphone aria-hidden="true" className="size-4" />
                  )}
                  Sign In with Phone
                </Button>
                <p className="text-xs text-muted-foreground">
                  Sign in with the phone number on your account. One-time codes are used to verify
                  your number after sign-in.
                </p>
              </form>
            </TabsContent>
          </Tabs>

          {SHOW_DEMO_LOGIN ? (
            <>
              <div className="my-6 flex items-center gap-3">
                <Separator className="flex-1" />
                <span className="text-[11px] tracking-wide text-muted-foreground uppercase">
                  1-click demo
                </span>
                <Separator className="flex-1" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                {DEMO_ACCOUNTS.map((account) => (
                  <Button
                    key={account.email}
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={signingIn}
                    onClick={() => void demoLogin(account.email)}
                  >
                    {account.label}
                  </Button>
                ))}
              </div>
              <p className="mt-2 text-center text-[11px] text-muted-foreground">
                Demo accounts share the password{" "}
                <code className="font-mono">{DEMO_LOGIN_PASSWORD}</code> — hide them with
                NEXT_PUBLIC_SHOW_DEMO_LOGIN=false.
              </p>
            </>
          ) : null}
        </div>
      </main>
    </div>
  );
}

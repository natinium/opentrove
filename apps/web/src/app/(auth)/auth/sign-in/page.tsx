import { Suspense } from "react";
import { SignInView } from "@/components/auth/sign-in-view";

export default function SignInPage() {
  return (
    <Suspense>
      <SignInView />
    </Suspense>
  );
}

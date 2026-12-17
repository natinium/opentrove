import { Suspense } from "react";
import { SignUpView } from "@/components/auth/sign-up-view";

export default function SignUpPage() {
  return (
    <Suspense>
      <SignUpView />
    </Suspense>
  );
}

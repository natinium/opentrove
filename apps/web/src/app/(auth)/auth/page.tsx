import { redirect } from "next/navigation";

/** `/auth` is not a page on its own — it always goes to sign-in. */
export default function AuthIndexPage() {
  redirect("/auth/sign-in");
}

import { redirect } from "next/navigation";

/** `/dashboard` always lands on the profile workspace. */
export default function DashboardPage() {
  redirect("/profile");
}

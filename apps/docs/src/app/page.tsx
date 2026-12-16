import { redirect } from "next/navigation";

/** The docs app serves the portal directly; `/` bounces into it. */
export default function HomePage() {
  redirect("/docs");
}

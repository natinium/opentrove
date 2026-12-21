/**
 * `(auth)` route group: standalone editorial layouts with no consumer
 * top navbar — just the app chrome floor (providers come from the root).
 */
export default function AuthLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <main id="main-content" className="min-h-dvh">
      {children}
    </main>
  );
}

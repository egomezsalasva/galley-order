import { AppShell } from "@/components/AppShell";

/**
 * Client AppShell wraps all app routes, so instant-navigation validation
 * cannot always reach child pages. Opt the shared shell out; pages still
 * stream dynamic work behind their own Suspense boundaries.
 */
export const instant = false;

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}

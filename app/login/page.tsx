import Image from "next/image";
import { Suspense } from "react";
import { redirectIfAuthenticated } from "./actions";
import { LoginForm } from "./LoginForm";
import styles from "./login.module.css";

type LoginPageProps = {
  searchParams: Promise<{ next?: string }>;
};

function safeNextPath(value: string | undefined): string {
  const next = (value ?? "").trim();
  if (
    !next.startsWith("/") ||
    next.startsWith("//") ||
    next.startsWith("/login")
  ) {
    return "/";
  }
  return next;
}

function LoginShell({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <div className={styles.brand}>
          <Image
            src="/galley-order-logo-white.png"
            alt="Galley Order"
            width={190}
            height={42}
            className={styles.brandLogo}
            priority
          />
        </div>
        <h1 className={styles.title}>Sign in</h1>
        <p className={styles.subtitle}>Enter the app password to continue.</p>
        {children}
      </div>
    </div>
  );
}

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  await redirectIfAuthenticated();
  const params = await searchParams;
  const nextPath = safeNextPath(params.next);
  return <LoginForm nextPath={nextPath} />;
}

export default function LoginPage({ searchParams }: LoginPageProps) {
  return (
    <LoginShell>
      <Suspense fallback={<p className={styles.loading}>Loading…</p>}>
        <LoginContent searchParams={searchParams} />
      </Suspense>
    </LoginShell>
  );
}

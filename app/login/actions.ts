"use server";

import { redirect } from "next/navigation";
import { verifyAppPassword } from "@/lib/auth/password";
import {
  createSession,
  deleteSession,
  hasValidSession,
} from "@/lib/auth/session";

export type LoginState = {
  error?: string;
};

function safeNextPath(value: FormDataEntryValue | null): string {
  const next = String(value ?? "").trim();
  if (
    !next.startsWith("/") ||
    next.startsWith("//") ||
    next.startsWith("/login")
  ) {
    return "/";
  }
  return next;
}

export async function loginAction(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const password = String(formData.get("password") ?? "");
  const next = safeNextPath(formData.get("next"));

  if (!password) {
    return { error: "Enter the password." };
  }

  try {
    if (!verifyAppPassword(password)) {
      return { error: "Wrong password." };
    }
  } catch {
    return { error: "Login is not configured (missing APP_PASSWORD)." };
  }

  try {
    await createSession();
  } catch {
    return { error: "Login is not configured (missing AUTH_SECRET)." };
  }

  redirect(next);
}

export async function logoutAction(): Promise<void> {
  await deleteSession();
  redirect("/login");
}

export async function redirectIfAuthenticated(): Promise<void> {
  if (await hasValidSession()) {
    redirect("/");
  }
}

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, SESSION_MAX_AGE_SECONDS } from "./constants";
import { createSessionToken, verifySessionToken } from "./token";

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

export async function createSession(): Promise<void> {
  const token = await createSessionToken();
  const cookieStore = await cookies();
  cookieStore.set(
    SESSION_COOKIE,
    token,
    cookieOptions(SESSION_MAX_AGE_SECONDS),
  );
}

export async function deleteSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, "", cookieOptions(0));
}

export async function hasValidSession(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  return verifySessionToken(token);
}

/** Throw/redirect if the shared-password session is missing. Call from server actions & route handlers. */
export async function requireSession(): Promise<void> {
  if (await hasValidSession()) return;
  redirect("/login");
}

export async function requireSessionApi(): Promise<Response | null> {
  if (await hasValidSession()) return null;
  return Response.json({ error: "Unauthorized" }, { status: 401 });
}

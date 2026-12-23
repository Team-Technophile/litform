import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";

/** Current session, or null when signed out. Safe to call in any server component. */
export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}

/** Current session, redirecting to sign-in when there isn't one. */
export async function requireSession() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  return session;
}

import type { NextRequest } from "next/server";
import { authClient } from "@/features/auth/lib/client";

/**
 * Whether the request carries a valid better-auth session (checked against
 * the CMS by forwarding just the cookie). The submit routes upload logos to
 * Strapi with the server's own token before the browser creates the
 * submission itself (authenticated, against the CMS), so this keeps anonymous
 * callers from using them as an open upload endpoint. Bots are kept out at
 * sign-up instead (the CMS's `captcha()` plugin).
 */
export async function hasSession(req: NextRequest): Promise<boolean> {
  const cookie = req.headers.get("cookie");
  if (!cookie) return false;

  const { data } = await authClient.getSession({
    fetchOptions: { headers: { cookie }, cache: "no-store" },
  });
  return !!data?.session;
}

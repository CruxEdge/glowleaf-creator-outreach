import { NextRequest, NextResponse } from "next/server";
import { authUrl, oauthConfigured } from "@/lib/gmail";
import { checkAdminKey, makeState } from "@/lib/admin";

export const dynamic = "force-dynamic";

/** Starts Google OAuth. POST from the settings form with the admin key. */
export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  const key = (form?.get("key") as string) || "";
  if (!oauthConfigured()) return NextResponse.redirect(new URL("/settings?error=not_configured", req.url), 303);
  if (!checkAdminKey(key)) return NextResponse.redirect(new URL("/settings?error=bad_key", req.url), 303);
  return NextResponse.redirect(authUrl(makeState()), 303);
}

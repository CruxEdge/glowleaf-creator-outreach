import { NextRequest, NextResponse } from "next/server";
import { getAccount, saveAccount } from "@/lib/gmail";
import { checkAdminKey } from "@/lib/admin";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  if (!checkAdminKey((form?.get("key") as string) || "")) return NextResponse.redirect(new URL("/settings?error=bad_key", req.url), 303);
  const acc = await getAccount();
  if (acc) {
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(acc.refresh_token)}`, { method: "POST" }).catch(() => {});
  }
  await saveAccount(null);
  return NextResponse.redirect(new URL("/settings?disconnected=1", req.url), 303);
}

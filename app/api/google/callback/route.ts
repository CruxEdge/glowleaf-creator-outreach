import { NextRequest, NextResponse } from "next/server";
import { exchangeCode, saveAccount } from "@/lib/gmail";
import { verifyState } from "@/lib/admin";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const back = (q: string) => NextResponse.redirect(new URL(`/settings?${q}`, req.url), 303);
  if (p.get("error")) return back(`error=${encodeURIComponent(p.get("error") || "denied")}`);
  if (!verifyState(p.get("state"))) return back("error=bad_state");
  const code = p.get("code");
  if (!code) return back("error=no_code");
  try {
    const acc = await exchangeCode(code);
    await saveAccount(acc);
    return back("connected=1");
  } catch (err) {
    return back(`error=${encodeURIComponent((err as Error).message.slice(0, 200))}`);
  }
}

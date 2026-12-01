import { NextRequest } from "next/server";
import { emailMode } from "@/lib/email";
import { timers } from "@/lib/engine";
import { json } from "@/lib/http";
import { FALLBACK_MODELS } from "@/lib/ai";
import { accessToken, getAccount, oauthConfigured, redirectUri } from "@/lib/gmail";

export const dynamic = "force-dynamic";

/** Mode check. ?deep=1 also checks the Gmail token and OpenRouter (no secrets returned). */
export async function GET(req: NextRequest) {
  const acc = await getAccount().catch(() => null);
  const out: Record<string, unknown> = {
    ok: true,
    email_mode: await emailMode(),
    email_provider: "gmail-smtp-oauth",
    gmail_account: acc?.email || null,
    oauth_configured: oauthConfigured(),
    oauth_redirect_uri: redirectUri(),
    ai: process.env.OPENROUTER_API_KEY ? `openrouter:${process.env.OPENROUTER_MODEL || "openai/gpt-4o-mini"}` : "fallback-rules",
    database: process.env.SUPABASE_URL ? "supabase" : "memory",
    timers_minutes: timers(),
  };
  if (req.nextUrl.searchParams.get("deep") === "1") {
    if (acc) {
      try {
        await accessToken(acc);
        out.gmail_token = "ok";
      } catch (e) {
        out.gmail_token = { error: (e as Error).message };
      }
    }
    if (process.env.OPENROUTER_API_KEY) {
      try {
        const r = await fetch("https://openrouter.ai/api/v1/key", { headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}` } });
        out.openrouter = { key: r.ok ? "ok" : `HTTP ${r.status}`, models: FALLBACK_MODELS };
      } catch (e) {
        out.openrouter = { error: (e as Error).message };
      }
    }
  }
  return json(out);
}

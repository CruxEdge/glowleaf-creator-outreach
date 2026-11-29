import { emailMode } from "@/lib/email";
import { timers } from "@/lib/engine";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";
export async function GET() {
  return json({
    ok: true,
    email_mode: emailMode(),
    ai: process.env.OPENROUTER_API_KEY ? "openrouter" : "fallback-rules",
    database: process.env.SUPABASE_URL ? "supabase" : "memory",
    timers_minutes: timers(),
  });
}

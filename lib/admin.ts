import { createHmac, timingSafeEqual } from "crypto";

/** The settings page is protected by ADMIN_KEY so only the brand manager can connect or disconnect Gmail. */
export function checkAdminKey(key: string | null | undefined) {
  const want = process.env.ADMIN_KEY || "";
  if (!want || !key) return false;
  const a = Buffer.from(key), b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

const secret = () => process.env.GOOGLE_CLIENT_SECRET || process.env.ADMIN_KEY || "glowleaf";
/** Signed, short-lived OAuth state (prevents CSRF on the callback). */
export function makeState() {
  const ts = Date.now().toString();
  return `${ts}.${createHmac("sha256", secret()).update(ts).digest("hex").slice(0, 32)}`;
}
export function verifyState(state: string | null) {
  if (!state) return false;
  const [ts, sig] = state.split(".");
  if (!ts || !sig || Date.now() - Number(ts) > 15 * 60000) return false;
  const want = createHmac("sha256", secret()).update(ts).digest("hex").slice(0, 32);
  return sig.length === want.length && timingSafeEqual(Buffer.from(sig), Buffer.from(want));
}

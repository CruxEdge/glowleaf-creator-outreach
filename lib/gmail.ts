import nodemailer from "nodemailer";
import { getRepo } from "./db";

/**
 * Gmail with Google OAuth 2.0.
 * - The brand manager connects her Google account once at /settings.
 * - We keep the refresh token (scope https://mail.google.com/) in the database.
 * - SENDING: Gmail SMTP (smtp.gmail.com:465) authenticated with XOAUTH2.
 * - RECEIVING: the Gmail API reads replies addressed to plus-aliases
 *   (you+gl-<invitation-id>@domain), which land in the same inbox.
 */

export const GMAIL_SCOPE = "https://mail.google.com/";
const SETTINGS_KEY = "gmail";

export interface GmailAccount {
  email: string;
  refresh_token: string;
  connected_at: string;
}

export function appUrl() {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return "http://localhost:3000";
}
export const redirectUri = () => `${appUrl()}/api/google/callback`;
export const oauthConfigured = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

export function authUrl(state: string) {
  const q = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID || "",
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: `${GMAIL_SCOPE} openid email`,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

export async function exchangeCode(code: string): Promise<GmailAccount> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID || "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
      redirect_uri: redirectUri(),
      grant_type: "authorization_code",
    }),
  });
  const d = (await res.json()) as { refresh_token?: string; access_token?: string; id_token?: string; error_description?: string; error?: string };
  if (!res.ok || !d.access_token) throw new Error(d.error_description || d.error || "Google token exchange failed");
  if (!d.refresh_token) throw new Error("Google did not return a refresh token. Remove the app's access in your Google Account and connect again.");
  const email = await profileEmail(d.access_token);
  return { email, refresh_token: d.refresh_token, connected_at: new Date().toISOString() };
}

async function profileEmail(accessToken: string) {
  const r = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/profile", { headers: { Authorization: `Bearer ${accessToken}` } });
  const d = (await r.json()) as { emailAddress?: string; error?: { message?: string } };
  if (!r.ok || !d.emailAddress) throw new Error("Could not read the Gmail profile: " + (d.error?.message || r.status));
  return d.emailAddress.toLowerCase();
}

// ---- stored account -------------------------------------------------------

let cached: { acc: GmailAccount | null; at: number } | null = null;

export async function getAccount(): Promise<GmailAccount | null> {
  if (cached && Date.now() - cached.at < 30000) return cached.acc;
  const acc = (await getRepo().getSetting(SETTINGS_KEY)) as GmailAccount | null;
  cached = { acc, at: Date.now() };
  return acc;
}
export async function saveAccount(acc: GmailAccount | null) {
  await getRepo().setSetting(SETTINGS_KEY, acc);
  cached = null;
  token = null;
}

let token: { value: string; exp: number } | null = null;
export async function accessToken(acc: GmailAccount): Promise<string> {
  if (token && token.exp > Date.now() + 60000) return token.value;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID || "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
      refresh_token: acc.refresh_token,
      grant_type: "refresh_token",
    }),
  });
  const d = (await res.json()) as { access_token?: string; expires_in?: number; error?: string; error_description?: string };
  if (!res.ok || !d.access_token) throw new Error(`Google token refresh failed: ${d.error_description || d.error || res.status}`);
  token = { value: d.access_token, exp: Date.now() + (d.expires_in || 3600) * 1000 };
  return token.value;
}

// ---- plus-address routing --------------------------------------------------

/** you@domain -> you+gl-<id>@domain. Replies to this land in the same inbox and identify the invitation. */
export function plusAlias(email: string, invitationId: string) {
  const [local, domain] = email.split("@");
  return `${local.split("+")[0]}+gl-${invitationId}@${domain}`;
}
export const PLUS_RE = /\+gl-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})@/i;

// ---- SMTP send (XOAUTH2) ---------------------------------------------------

export async function smtpSend(
  acc: GmailAccount,
  m: { to: string; subject: string; text: string; html?: string; replyTo?: string; inReplyTo?: string | null }
): Promise<string> {
  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { type: "OAuth2", user: acc.email, accessToken: await accessToken(acc) },
  });
  const fromName = process.env.EMAIL_FROM_NAME || "Glowleaf Partnerships";
  const info = await transporter.sendMail({
    from: { name: fromName, address: acc.email },
    to: m.to,
    subject: m.subject,
    text: m.text,
    html: m.html,
    replyTo: m.replyTo,
    ...(m.inReplyTo ? { inReplyTo: m.inReplyTo, references: [m.inReplyTo] } : {}),
  });
  return info.messageId;
}

// ---- Gmail API read --------------------------------------------------------

interface GPart { mimeType?: string; body?: { data?: string }; parts?: GPart[]; headers?: { name: string; value: string }[] }
export interface GMessage { id: string; threadId: string; internalDate?: string; payload?: GPart; labelIds?: string[] }

async function gapi<T>(acc: GmailAccount, path: string): Promise<T> {
  const r = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/${path}`, { headers: { Authorization: `Bearer ${await accessToken(acc)}` } });
  if (!r.ok) throw new Error(`Gmail API ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return (await r.json()) as T;
}

export const header = (m: GMessage, name: string) =>
  m.payload?.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || "";

const b64 = (s: string) => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");

export function bodyText(m: GMessage): { text: string; html: string } {
  let text = "";
  let html = "";
  const walk = (p?: GPart) => {
    if (!p) return;
    if (p.mimeType === "text/plain" && p.body?.data && !text) text = b64(p.body.data);
    else if (p.mimeType === "text/html" && p.body?.data && !html) html = b64(p.body.data);
    p.parts?.forEach(walk);
  };
  walk(m.payload);
  return { text, html };
}

/** Recent messages that might be replies (metadata only), newest first. */
export async function listRecent(acc: GmailAccount, max = 40): Promise<GMessage[]> {
  const list = await gapi<{ messages?: { id: string }[] }>(acc, `messages?maxResults=${max}&q=${encodeURIComponent("newer_than:2d -in:chats")}`);
  const out: GMessage[] = [];
  for (const { id } of list.messages || []) {
    out.push(await gapi<GMessage>(acc, `messages/${id}?format=metadata&metadataHeaders=To&metadataHeaders=Cc&metadataHeaders=Delivered-To&metadataHeaders=From&metadataHeaders=Subject`));
  }
  return out;
}
export const getFull = (acc: GmailAccount, id: string) => gapi<GMessage>(acc, `messages/${id}?format=full`);

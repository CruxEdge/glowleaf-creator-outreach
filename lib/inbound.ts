import { getRepo } from "./db";
import { handleReply } from "./engine";
import { bodyText, getAccount, getFull, header, listRecent, oauthConfigured, PLUS_RE } from "./gmail";
import type { Invitation } from "./types";

/**
 * INPUT step for replies: read the connected Gmail inbox and route each reply
 * sent to you+gl-<invitation-id>@... to its invitation. Runs every minute.
 */

const INV_RE = /\[\s*(INV-[A-Za-z0-9_-]+)\s*\]/i;

export const bareEmail = (s: string | undefined | null) => {
  if (!s) return "";
  const m = s.match(/<([^>]+)>/);
  return (m ? m[1] : s).trim().toLowerCase();
};

export function htmlToText(html: string) {
  return html
    .replace(/<blockquote[\s\S]*?<\/blockquote>/gi, "")
    .replace(/<div class="gmail_quote[\s\S]*$/i, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function resolveInvitation(addresses: string[], subject: string, from: string): Promise<Invitation | null> {
  const repo = getRepo();
  for (const a of addresses) {
    const m = a.match(PLUS_RE);
    if (m) {
      const inv = await repo.getInvitation(m[1].toLowerCase());
      if (inv) return inv;
    }
  }
  // Fallback: [INV-xxx] in the subject + sender address.
  const inviteId = subject.match(INV_RE)?.[1] || null;
  if (!inviteId || !from) return null;
  const candidates = await repo.findOpenInvitations(inviteId, from);
  return candidates.find((c) => c.state !== "final") || candidates[0] || null;
}

export async function pollGmail() {
  if (!oauthConfigured()) return [];
  const acc = await getAccount();
  if (!acc) return [];
  const repo = getRepo();
  const recent = await listRecent(acc, 40);
  const results: unknown[] = [];
  // oldest first so a thread is processed in order
  for (const meta of recent.reverse()) {
    const addrs = ["To", "Cc", "Delivered-To"].map((h) => header(meta, h)).join(",");
    const subject = header(meta, "Subject");
    const from = bareEmail(header(meta, "From"));
    const isAlias = PLUS_RE.test(addrs);
    const looksLikeReply = isAlias || (INV_RE.test(subject) && /^re:/i.test(subject) && from !== acc.email);
    if (!looksLikeReply) continue;
    if (!(await repo.markInboundSeen(`gmail:${meta.id}`))) continue;
    try {
      const inv = await resolveInvitation(addrs.split(","), subject, from);
      if (!inv) { results.push({ id: meta.id, unmatched: true }); continue; }
      const full = await getFull(acc, meta.id);
      const { text, html } = bodyText(full);
      const body = text || htmlToText(html);
      results.push(await handleReply(inv.id, body, { from, subject, providerId: `gmail:${meta.id}` }));
    } catch (err) {
      await repo.unmarkInboundSeen(`gmail:${meta.id}`);
      results.push({ id: meta.id, ok: false, error: (err as Error).message });
    }
  }
  return results;
}

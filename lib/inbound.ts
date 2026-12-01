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

const baseOf = (email: string) => {
  const [l, d] = email.toLowerCase().split("@");
  return `${(l || "").split("+")[0]}@${d || ""}`;
};

/**
 * Demo/self-test case: when the creators are plus-aliases of the connected
 * mailbox (you+riya@...), Gmail sends your reply to the alias instead of the
 * Reply-To. Treat "Re: [INV-x]" sent from the mailbox to that invitation's
 * creator address as the creator's reply.
 */
async function resolveSelfReply(addresses: string[], subject: string, from: string, mailbox: string): Promise<Invitation | null> {
  if (baseOf(from) !== baseOf(mailbox)) return null;
  const inviteId = subject.match(INV_RE)?.[1];
  if (!inviteId || !/^\s*re:/i.test(subject)) return null;
  const to = addresses.map(bareEmail).filter(Boolean);
  for (const addr of to) {
    if (baseOf(addr) !== baseOf(mailbox)) continue;
    const c = await getRepo().findOpenInvitations(inviteId, addr);
    const hit = c.find((x) => x.state !== "final") || c[0];
    if (hit) return hit;
  }
  return null;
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
    const looksLikeReply = isAlias || (INV_RE.test(subject) && /^\s*re:/i.test(subject));
    if (!looksLikeReply) continue;
    if (!(await repo.markInboundSeen(`gmail:${meta.id}`))) continue;
    try {
      const list = addrs.split(",");
      const inv = (await resolveSelfReply(list, subject, from, acc.email)) || (baseOf(from) === baseOf(acc.email) && !isAlias ? null : await resolveInvitation(list, subject, from));
      if (!inv) { results.push({ id: meta.id, unmatched: true }); continue; }
      const full = await getFull(acc, meta.id);
      const { text, html } = bodyText(full);
      const body = text || htmlToText(html);
      results.push(await handleReply(inv.id, body, { from: baseOf(from) === baseOf(acc.email) ? inv.creator_email : from, subject, providerId: `gmail:${meta.id}` }));
    } catch (err) {
      await repo.unmarkInboundSeen(`gmail:${meta.id}`);
      results.push({ id: meta.id, ok: false, error: (err as Error).message });
    }
  }
  return results;
}

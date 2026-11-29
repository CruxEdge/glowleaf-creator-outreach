import { getRepo } from "./db";
import type { Invitation, MessageKind } from "./types";

/** OUTPUT step: send an email via Resend (or log it in mock mode) and record it. */

export const emailMode = () => (process.env.RESEND_API_KEY ? "live" : "mock");
const FROM = () => process.env.EMAIL_FROM || "Glowleaf Partnerships <outreach@glowleaf.example>";

/** Address creators reply to. Plus-addressing lets us route each reply to its invitation. */
export function replyToFor(inv: Pick<Invitation, "id">): string | undefined {
  const domain = process.env.INBOUND_DOMAIN;
  if (!domain) return undefined;
  return `reply+${inv.id}@${domain}`;
}

let lastSend = 0;
async function throttle() {
  const wait = lastSend + 600 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastSend = Date.now();
}

export interface OutgoingEmail {
  to: string;
  subject: string;
  text: string;
  kind: MessageKind;
  campaignId: string | null;
  invitationId?: string | null;
  replyTo?: string;
}

export async function sendEmail(e: OutgoingEmail): Promise<{ ok: boolean; id?: string; error?: string }> {
  let delivery = "mock";
  let providerId: string | undefined;
  let result: { ok: boolean; id?: string; error?: string } = { ok: true };

  if (emailMode() === "live") {
    try {
      // Resend allows ~2 requests/second: space calls out and retry on 429.
      let res: Response | null = null;
      for (let attempt = 0; attempt < 4; attempt++) {
        await throttle();
        res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: FROM(),
          to: [e.to],
          subject: e.subject,
          text: e.text,
          ...(e.replyTo ? { reply_to: e.replyTo } : {}),
        }),
        });
        if (res.status !== 429) break;
        await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      }
      res = res!;
      const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
      if (!res.ok) {
        delivery = `failed: ${data.message || res.status}`;
        result = { ok: false, error: data.message || `HTTP ${res.status}` };
      } else {
        delivery = "sent";
        providerId = data.id;
        result = { ok: true, id: data.id };
      }
    } catch (err) {
      delivery = `failed: ${(err as Error).message}`;
      result = { ok: false, error: (err as Error).message };
    }
  }

  try {
    await getRepo().insertMessage({
      campaign_id: e.campaignId,
      invitation_id: e.invitationId ?? null,
      direction: "out",
      kind: e.kind,
      to_email: e.to,
      from_email: FROM(),
      subject: e.subject,
      body: e.text,
      provider_id: providerId ?? null,
      delivery,
    });
  } catch (err) {
    console.error("Could not log outgoing email", err);
  }
  return result;
}

// ---------------------------------------------------------------------------
// Templates. Every creator/manager email about an invitation starts with [INV-xxx].
// ---------------------------------------------------------------------------

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const first = (inv: Invitation) => (inv.creator_name || "there").split(" ")[0];
const sign = "\n\nWarm regards,\nGlowleaf Partnerships\nGlowleaf Skincare, Mumbai";

function briefBlock(inv: Invitation) {
  return [
    `Campaign: ${inv.campaign_name || "-"}`,
    `Deliverables: ${inv.deliverables || "-"}`,
    `Posting deadline: ${inv.post_deadline || "-"}`,
  ].join("\n");
}

export const templates = {
  offer: (inv: Invitation) => ({
    subject: `[${inv.invite_id}] Collaboration invite: ${inv.campaign_name || "Glowleaf campaign"}`,
    text:
      `Hi ${first(inv)},\n\nWe'd love to have you on our next Glowleaf campaign.\n\n${briefBlock(inv)}\n` +
      `Fee: ${inr(inv.standard_fee)}\n\n` +
      `Could you reply to this email to let us know if you're in at ${inr(inv.standard_fee)}? ` +
      `A simple "Yes, confirmed" is all we need.` +
      sign,
  }),
  reminder: (inv: Invitation) => ({
    subject: `[${inv.invite_id}] Reminder: ${inv.campaign_name || "Glowleaf campaign"}`,
    text:
      `Hi ${first(inv)},\n\nJust a gentle reminder about our invitation below. We're locking the line-up soon.\n\n` +
      `${briefBlock(inv)}\nFee on offer: ${inr(inv.current_offer)}\n\n` +
      `Please reply to let us know if you're in.` +
      sign,
  }),
  clarify: (inv: Invitation) => ({
    subject: `[${inv.invite_id}] Quick check: ${inv.campaign_name || "Glowleaf campaign"}`,
    text:
      `Hi ${first(inv)},\n\nThanks for getting back to us! We weren't quite sure from your reply whether you'd like to go ahead.\n\n` +
      `Could you confirm with a clear yes or no for ${inr(inv.current_offer)}? If you have a different fee in mind, please tell us the exact amount.` +
      sign,
  }),
  counter: (inv: Invitation, asked: number) => ({
    subject: `[${inv.invite_id}] Our best offer: ${inv.campaign_name || "Glowleaf campaign"}`,
    text:
      `Hi ${first(inv)},\n\nThank you for coming back with ${inr(asked)}. We really value your work, but that is above our budget for this campaign.\n\n` +
      `The best we can do is ${inr(inv.max_fee)}, which is our final offer. Please reply to confirm if that works for you.` +
      sign,
  }),
  confirm: (inv: Invitation, fee: number) => ({
    subject: `[${inv.invite_id}] Confirmed: ${inv.campaign_name || "Glowleaf campaign"} at ${inr(fee)}`,
    text:
      `Hi ${first(inv)},\n\nWonderful, you're confirmed!\n\n${briefBlock(inv)}\nAgreed fee: ${inr(fee)}\n\n` +
      `Our brand manager will share product and posting details shortly.` +
      sign,
  }),
  declineAck: (inv: Invitation) => ({
    subject: `[${inv.invite_id}] Thank you: ${inv.campaign_name || "Glowleaf campaign"}`,
    text: `Hi ${first(inv)},\n\nThanks for letting us know. No problem at all. We hope to work together on a future campaign.` + sign,
  }),
  politeNo: (inv: Invitation) => ({
    subject: `[${inv.invite_id}] Thank you: ${inv.campaign_name || "Glowleaf campaign"}`,
    text:
      `Hi ${first(inv)},\n\nThank you for considering it. Unfortunately we can't go beyond ${inr(inv.max_fee)} for this campaign, ` +
      `so we'll have to pass this time. We'd love to work together on a future campaign.` +
      sign,
  }),
  unclearClose: (inv: Invitation) => ({
    subject: `[${inv.invite_id}] Thank you: ${inv.campaign_name || "Glowleaf campaign"}`,
    text:
      `Hi ${first(inv)},\n\nThanks for your reply. As we couldn't get a clear confirmation, we'll take it as a pass for this campaign. ` +
      `We hope to work together another time.` +
      sign,
  }),
  holding: (inv: Invitation) => ({
    subject: `[${inv.invite_id}] Re: ${inv.campaign_name || "Glowleaf campaign"}`,
    text:
      `Hi ${first(inv)},\n\nThanks for your reply. Your request goes beyond the brief we can confirm on our own, ` +
      `so we've passed it to our brand manager. She will get back to you directly.` +
      sign,
  }),
  escalation: (inv: Invitation, reason: string, creatorText: string, feeNote: string) => ({
    subject: `ESCALATION [${inv.invite_id}]`,
    text:
      `Hi,\n\nInvitation ${inv.invite_id} needs your decision.\n\n` +
      `Creator: ${inv.creator_name || inv.creator_id} <${inv.creator_email}>\n` +
      `${briefBlock(inv)}\n` +
      `Standard fee: ${inr(inv.standard_fee)} | Approved max: ${inr(inv.max_fee)}\n` +
      `${feeNote}\n\n` +
      `Why this is escalated: ${reason}\n\n` +
      `The system has neither agreed to nor refused this request, and has told the creator you'll be in touch.\n\n` +
      `Creator's reply:\n----------------\n${creatorText.trim()}\n----------------\n\n` +
      `- Glowleaf creator outreach`,
  }),
};

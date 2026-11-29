"use client";
import { useCallback, useEffect, useState } from "react";
import type { Campaign, Invitation, Message } from "@/lib/types";

type View = { ok: boolean; error?: string; campaign: Campaign; invitations: Invitation[]; messages: Message[]; summary: string[] };

const SAMPLES = [
  "Yes, happy to do it. Confirmed!",
  "I'd do it for 12000.",
  "My rate is 20000, I have 80k followers and another brand offered more.",
  "Okay, fine, I accept your final offer.",
  "Sounds interesting, maybe? Let me think.",
  "Yes at 11000, but I need 3 months exclusivity.",
  "Can you use my reel in your paid ads? Then 15000.",
  "Not interested, thanks.",
  "Please stop emailing me.",
];

const inr = (n: number | null | undefined) => (n == null ? "-" : `₹${n.toLocaleString("en-IN")}`);
const time = (s: string) => new Date(s).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" });

export default function Dashboard({ id }: { id: string }) {
  const [view, setView] = useState<View | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/campaigns/${id}`, { cache: "no-store" });
      const d = (await r.json()) as View;
      if (!d.ok) setErr(d.error || "Could not load campaign");
      else { setView(d); setErr(null); }
    } catch (e) { setErr((e as Error).message); }
  }, [id]);

  useEffect(() => {
    load();
    const t = setInterval(async () => {
      await fetch("/api/tick", { method: "POST" }).catch(() => {});
      load();
    }, 8000);
    return () => clearInterval(t);
  }, [load]);

  if (err) return <div className="err">{err}</div>;
  if (!view) return <p className="muted">Loading…</p>;
  const { campaign, invitations, messages, summary } = view;

  if (campaign.status === "rejected") {
    return (
      <>
        <h1>Roster rejected</h1>
        <p className="lead">Uploaded {new Date(campaign.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} · {campaign.file_name}</p>
        <div className="err"><b>Nothing was sent to creators.</b> Fix these problems and upload again:
          <ul>{campaign.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
        </div>
        <h2>Emails sent</h2>
        <div className="thread">{messages.map((m) => <Msg key={m.id} m={m} />)}{!messages.length && <p className="muted">No valid manager email in the file, so the problems are shown here only.</p>}</div>
      </>
    );
  }

  const count = (s: string) => invitations.filter((i) => (i.status || "PENDING") === s).length;
  const selected = invitations.find((i) => i.id === sel) || null;
  const thread = selected ? messages.filter((m) => m.invitation_id === selected.id) : messages.filter((m) => m.kind === "summary" || m.kind === "escalation");

  async function send(text: string) {
    if (!selected || !text.trim()) return;
    setBusy(true);
    await fetch("/api/simulate-reply", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ invitation_id: selected.id, text }) });
    setReply("");
    await load();
    setBusy(false);
  }

  return (
    <>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <h1>{invitations[0]?.campaign_name || "Campaign"}</h1>
          <p className="lead" style={{ marginBottom: 0 }}>
            {campaign.file_name} · uploaded {new Date(campaign.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} ·{" "}
            <span className={`pill ${campaign.status}`}>{campaign.status}</span>
          </p>
        </div>
        <button className="btn ghost small" onClick={async () => { await fetch("/api/tick", { method: "POST" }); load(); }}>Refresh now</button>
      </div>

      <div className="stats">
        {["CONFIRMED", "DECLINED", "ESCALATED", "NO_RESPONSE", "PENDING"].map((s) => (
          <div className="stat" key={s}><b>{count(s)}</b><span className={`pill ${s}`}>{s}</span></div>
        ))}
      </div>

      <div className="grid2">
        <div>
          <div className="card" style={{ padding: 0 }}>
            <table>
              <thead><tr><th>Invite</th><th>Creator</th><th>Std / Max</th><th>Offer</th><th>Status</th></tr></thead>
              <tbody>
                {invitations.map((i) => (
                  <tr key={i.id} className={`clickable ${sel === i.id ? "sel" : ""}`} onClick={() => setSel(sel === i.id ? null : i.id)}>
                    <td><b>{i.invite_id}</b></td>
                    <td>{i.creator_name}<div className="muted" style={{ fontSize: 12 }}>{i.creator_email}</div></td>
                    <td>{inr(i.standard_fee)} / {inr(i.max_fee)}</td>
                    <td>{i.status === "CONFIRMED" ? <b>{inr(i.agreed_fee)}</b> : inr(i.current_offer)}</td>
                    <td>
                      <span className={`pill ${i.status || "PENDING"}`}>{i.status || "PENDING"}</span>
                      <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>
                        {i.outcome_reason || [i.clarification_asked && "clarification asked", i.countered_with_max && "final offer made", i.reminder_sent && "reminded"].filter(Boolean).join(" · ") || "awaiting reply"}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h2>Summary for the manager</h2>
          <pre className="summary">{summary.join("\n")}</pre>
          <p className="muted" style={{ fontSize: 12 }}>
            {campaign.summary_sent_at ? `“Creator outreach summary” emailed at ${time(campaign.summary_sent_at)}.` : "Emailed automatically once every invitation is settled (within 2 hours of upload)."}
          </p>
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0 }}>{selected ? `${selected.invite_id} · ${selected.creator_name}` : "Manager inbox"}</h2>
          {!selected && <p className="muted" style={{ fontSize: 13 }}>Click an invitation to see its email thread.</p>}
          <div className="thread">
            {thread.map((m) => <Msg key={m.id} m={m} />)}
            {!thread.length && <p className="muted">Nothing yet.</p>}
          </div>
          {selected && selected.state !== "final" && (
            <div style={{ marginTop: 14 }}>
              <b style={{ fontSize: 13 }}>Simulate a creator reply</b> <span className="muted" style={{ fontSize: 12 }}>(for testing; real replies arrive by email)</span>
              <div className="chips">{SAMPLES.map((s) => <span key={s} className="chip" onClick={() => setReply(s)}>{s.length > 34 ? s.slice(0, 34) + "…" : s}</span>)}</div>
              <textarea value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Type what the creator replied…" />
              <button className="btn small" disabled={busy || !reply.trim()} onClick={() => send(reply)} style={{ marginTop: 8 }}>{busy ? "Processing…" : "Send as creator"}</button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function Msg({ m }: { m: Message }) {
  const mgr = m.kind === "escalation" || m.kind === "summary" || m.kind === "file_error";
  const ai = m.ai as { intent?: string; fee?: number | null; asks_exclusivity?: boolean; asks_usage_rights?: boolean; summary?: string; source?: string; note?: string } | null;
  return (
    <div className={`msg ${m.direction} ${mgr ? "mgr" : ""}`}>
      <div className="meta">
        <span>{m.direction === "in" ? `From ${m.from_email}` : `To ${m.to_email}`}</span>
        <span>{time(m.created_at)} · {m.kind}{m.delivery && m.direction === "out" ? ` · ${m.delivery}` : ""}</span>
      </div>
      {m.subject && <div className="subj">{m.subject}</div>}
      <div className="body">{m.body}</div>
      {ai && (ai.intent || ai.note) && (
        <div className="ai">
          {ai.note ? ai.note : <>AI read: <b>{ai.intent}</b>{ai.fee ? ` · fee ₹${ai.fee}` : ""}{ai.asks_exclusivity ? " · exclusivity" : ""}{ai.asks_usage_rights ? " · usage rights" : ""}{ai.source === "fallback" ? " · (fallback rules)" : ""}{ai.summary ? ` · ${ai.summary}` : ""}</>}
        </div>
      )}
    </div>
  );
}

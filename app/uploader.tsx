"use client";
import { useRef, useState } from "react";

type Resp = {
  ok: boolean;
  campaign_id?: string;
  errors?: string[];
  message?: string;
  manager_notified?: string[];
  sent_to_creators?: number;
  email_mode?: string;
};

export default function Uploader() {
  const [file, setFile] = useState<File | null>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resp, setResp] = useState<Resp | null>(null);
  const input = useRef<HTMLInputElement>(null);

  async function submit() {
    if (!file) return;
    setBusy(true);
    setResp(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await fetch("/api/campaigns", { method: "POST", body: fd });
      const data = (await r.json().catch(() => ({ ok: false, errors: ["Unexpected server response."] }))) as Resp;
      setResp(data);
      if (data.ok && data.campaign_id) setTimeout(() => (window.location.href = `/campaigns/${data.campaign_id}`), 900);
    } catch (e) {
      setResp({ ok: false, errors: ["Upload failed: " + (e as Error).message] });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>Upload campaign roster</h2>
      <div
        className={`drop ${over ? "over" : ""}`}
        onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files?.[0]; if (f) { setFile(f); setResp(null); } }}
      >
        <input ref={input} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(e) => { setFile(e.target.files?.[0] || null); setResp(null); }} />
        {file ? <b>{file.name}</b> : <><b>Drop the roster .xlsx here</b><div className="muted">or click to choose a file</div></>}
      </div>
      <div className="row" style={{ marginTop: 14 }}>
        <button className="btn" disabled={!file || busy} onClick={submit}>{busy ? "Checking & sending…" : "Start outreach"}</button>
        <a href="/Glowleaf_Input_Template.xlsx" className="btn ghost small" download>Download template</a>
      </div>
      {resp && !resp.ok && (
        <div className="err" role="alert">
          <b>{resp.message || "The roster could not be processed."}</b>
          <ul>{(resp.errors || []).map((e, i) => <li key={i}>{e}</li>)}</ul>
          {resp.manager_notified && resp.manager_notified.length > 0 && <div style={{ marginTop: 8 }}>Emailed: {resp.manager_notified.join(", ")}</div>}
        </div>
      )}
      {resp && resp.ok && (
        <div className="ok">
          <b>{resp.message}</b>
          {resp.email_mode === "mock" && <div>(Mock email mode: emails are logged, not sent.)</div>}
          <div>Opening the campaign dashboard…</div>
        </div>
      )}
    </div>
  );
}

import { getAccount, oauthConfigured, redirectUri } from "@/lib/gmail";

export const dynamic = "force-dynamic";
export const metadata = { title: "Email settings · Glowleaf" };

const ERRORS: Record<string, string> = {
  bad_key: "That admin key isn't right.",
  not_configured: "Google OAuth isn't configured on the server yet (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).",
  bad_state: "The sign-in link expired. Please try again.",
  access_denied: "Google access was not granted.",
  no_code: "Google didn't return an authorisation code.",
};

export default async function Settings({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const acc = await getAccount().catch(() => null);
  const configured = oauthConfigured();
  return (
    <>
      <section className="hero">
        <span className="eyebrow">● Email account</span>
        <h1>Send and receive <span className="grad-text">from your Gmail.</span></h1>
        <p className="lead">
          Glowleaf sends every creator email through Gmail SMTP and reads replies from the same inbox using Google
          OAuth. No password is stored, and you can revoke access any time.
        </p>
      </section>

      <div className="grid2">
        <section className="glass card rise" aria-labelledby="acc-h">
          <h2 id="acc-h">Connected account</h2>
          <div role="status" aria-live="polite">
            {q.connected && <div className="alert ok"><b>Gmail connected.</b> New campaigns will send from this account.</div>}
            {q.disconnected && <div className="alert ok"><b>Disconnected.</b> Emails are now logged only (mock mode).</div>}
            {q.error && <div className="alert err"><b>{ERRORS[q.error] || q.error}</b></div>}
          </div>
          {acc ? (
            <div style={{ marginTop: 16 }}>
              <span className="pill CONFIRMED">Live</span>
              <p style={{ fontSize: 20, fontWeight: 600, margin: "12px 0 4px" }} className="num">{acc.email}</p>
              <p className="sub">Connected {new Date(acc.connected_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}</p>
              <p className="sub" style={{ marginTop: 10 }}>Creators reply to <code>{`${acc.email.split("@")[0]}+gl-<invitation-id>@${acc.email.split("@")[1]}`}</code>, which lands in this inbox.</p>
            </div>
          ) : (
            <div style={{ marginTop: 16 }}>
              <span className="pill PENDING">Not connected</span>
              <p className="sub" style={{ marginTop: 10 }}>Until a Gmail account is connected, emails are only logged on the dashboard (mock mode).</p>
            </div>
          )}
          <form method="post" action={acc ? "/api/google/disconnect" : "/api/google/connect"} style={{ marginTop: 20 }}>
            <label htmlFor="key" style={{ display: "block", fontWeight: 600, fontSize: 14, marginBottom: 6 }}>Admin key</label>
            <input id="key" name="key" type="password" required autoComplete="current-password"
              style={{ width: "100%", minHeight: 46, borderRadius: 12, border: "1px solid var(--hairline)", background: "var(--glass-strong)", padding: "0 14px", marginBottom: 12 }} />
            <button className={acc ? "btn ghost sm" : "btn"} type="submit" disabled={!configured}>
              {acc ? "Disconnect Gmail" : "Connect Gmail with Google →"}
            </button>
          </form>
        </section>

        <section className="glass card rise d1" aria-labelledby="how-h">
          <h2 id="how-h">How it works</h2>
          <ol className="steps">
            <li><b>Sending:</b> Gmail SMTP (<code>smtp.gmail.com:465</code>) signed in with an OAuth access token (XOAUTH2).</li>
            <li><b>Replies:</b> every email sets Reply-To to a plus-alias like <code>you+gl-…@</code>, so replies arrive in your inbox already tagged with their invitation.</li>
            <li><b>Reading:</b> once a minute the Gmail API checks the last two days for those replies.</li>
            <li><b>Threads:</b> follow-ups are sent as replies to the previous email, so each creator sees one conversation.</li>
          </ol>
          <p className="sub" style={{ marginTop: 14 }}>OAuth redirect URI: <code>{redirectUri()}</code></p>
        </section>
      </div>
    </>
  );
}

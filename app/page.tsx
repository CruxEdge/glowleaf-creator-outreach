import Uploader from "./uploader";
import RecentCampaigns from "./recent";

export const dynamic = "force-dynamic";

export default function Home() {
  return (
    <>
      <h1>Lock a campaign&apos;s creators in a day</h1>
      <p className="lead">
        Upload the campaign roster. Glowleaf emails every creator their standard fee, negotiates within the approved
        maximum, chases non-replies once, escalates anything off-brief to you, and sends you one summary when every
        invitation is settled.
      </p>
      <div className="grid2">
        <div className="card">
          <Uploader />
        </div>
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Rules the system follows</h2>
          <ol className="steps">
            <li>Each creator is offered their <b>standard fee</b>.</li>
            <li>Asks up to the <b>approved max</b> are agreed. Above it, we come back <b>once</b> with the max, then politely say no.</li>
            <li>Exclusivity or ad-reuse requests not in the brief go to you as <code>ESCALATION [INV-xxx]</code>.</li>
            <li>Unclear replies get <b>one</b> clarification, then count as a no.</li>
            <li>No reply gets <b>one</b> reminder, then <code>NO_RESPONSE</code>. Opt-outs are never emailed again.</li>
            <li>Broken roster? You&apos;re told what&apos;s wrong and <b>nothing</b> goes to creators.</li>
          </ol>
        </div>
      </div>
      <RecentCampaigns />
    </>
  );
}

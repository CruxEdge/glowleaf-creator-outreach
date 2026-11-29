import { getRepo } from "@/lib/db";

export default async function RecentCampaigns() {
  let campaigns: Awaited<ReturnType<ReturnType<typeof getRepo>["listCampaigns"]>> = [];
  try {
    campaigns = await getRepo().listCampaigns(10);
  } catch {
    return null;
  }
  if (!campaigns.length) return null;
  return (
    <>
      <h2>Recent uploads</h2>
      <div className="card" style={{ padding: 0 }}>
        <table>
          <thead><tr><th>Uploaded</th><th>File</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {campaigns.map((c) => (
              <tr key={c.id}>
                <td>{new Date(c.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</td>
                <td>{c.file_name || "-"}</td>
                <td><span className={`pill ${c.status}`}>{c.status}</span>{c.status === "rejected" && <span className="muted"> · {c.errors?.length || 0} problem(s)</span>}</td>
                <td><a href={`/campaigns/${c.id}`}>Open →</a></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

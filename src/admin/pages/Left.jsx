import Page from "../Page";
import { useRpc, when } from "../useRpc";

export default function Left() {
  const state = useRpc("admin_left");
  const rows = state.data ?? [];
  return (
    <Page title="Deleted accounts" text="Names and emails are not kept." state={state}>
      <div className="ad-card ad-scroll">
        <table>
          <thead>
            <tr>
              <th>Deleted</th>
              <th>Joined</th>
              <th>Fields</th>
              <th>Lessons done</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{when(r.deleted_at)}</td>
                <td>{when(r.joined_at)}</td>
                <td>{r.fields?.join(", ") || "-"}</td>
                <td>{r.completed_lessons}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="ad-mute">Nobody has deleted an account since logging started.</p>}
      </div>
    </Page>
  );
}

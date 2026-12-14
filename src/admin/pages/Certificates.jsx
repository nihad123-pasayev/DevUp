import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Page from "../Page";
import { when } from "../useRpc";
import { nameOf, useAllUsers } from "../useAllUsers";
import { supabase } from "../../supabaseclient";

// There is no list-all function yet, so each user is asked in turn. Fine for a small site.
export default function Certificates() {
  const users = useAllUsers();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (users.loading) return undefined;
    let off = false;
    (async () => {
      const all = [];
      for (let i = 0; i < users.data.length; i += 5) {
        const batch = users.data.slice(i, i + 5);
        const answers = await Promise.all(batch.map((u) => supabase.rpc("admin_user", { p_id: u.id })));
        if (off) return;
        answers.forEach(({ data, error: err }, k) => {
          if (err) setError(err.message);
          (data?.certificates ?? []).forEach((c) => all.push({ ...c, user: batch[k] }));
        });
      }
      setRows(all.sort((a, b) => new Date(b.issued_at) - new Date(a.issued_at)));
    })();
    return () => {
      off = true;
    };
  }, [users]);

  return (
    <Page
      title="Certificates"
      text={rows ? `${rows.length} issued` : ""}
      state={{ error: users.error || error, loading: !rows && !users.error }}
    >
      <div className="ad-card ad-scroll ad-flush">
        <table>
          <thead>
            <tr>
              <th>Certificate</th>
              <th>Name on it</th>
              <th>Account</th>
              <th>Code</th>
              <th>Issued</th>
            </tr>
          </thead>
          <tbody>
            {(rows ?? []).map((c) => (
              <tr key={c.code}>
                <td>{c.title}</td>
                <td>{c.recipient_name}</td>
                <td>
                  <Link to={`/users/${c.user.id}`}>{nameOf(c.user)}</Link>
                </td>
                <td>{c.code}</td>
                <td>{when(c.issued_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows && !rows.length && <p className="ad-empty">No certificates yet.</p>}
      </div>
    </Page>
  );
}

import { useState } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import Page from "../Page";
import { when } from "../useRpc";
import { FILTERS, nameOf, useAllUsers, useOnline } from "../useAllUsers";
import { Avatar } from "../ui";

export default function Users() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const users = useAllUsers();
  const online = useOnline();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const current = FILTERS.find((f) => f[0] === params.get("filter")) ?? FILTERS[0];
  const [filter, title, test] = current;

  const q = search.trim().toLowerCase();
  const rows = users.data.filter(
    (u) => test(u, online) && `${u.full_name ?? ""} ${u.username ?? ""} ${u.email ?? ""}`.toLowerCase().includes(q),
  );
  const shown = rows.slice(page * 50, page * 50 + 50);

  function download() {
    // a leading = + - @ would run as a formula in Excel
    const cell = (v) => `"${String(v ?? "").replace(/^[=+\-@]/, "'$&").replaceAll('"', '""')}"`;
    const lines = [
      ["Name", "Username", "Email", "Fields", "Joined", "Last active"],
      ...rows.map((u) => [u.full_name, u.username, u.email, u.fields?.join(" "), u.created_at, u.last_active]),
    ];
    const url = URL.createObjectURL(new Blob(["\ufeff" + lines.map((l) => l.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `devup-users-${filter}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Page
      title={filter === "all" ? "Users" : title}
      text={users.loading ? "" : `${rows.length} ${rows.length === 1 ? "person" : "people"}`}
      state={users}
    >
      <div className="ad-tools">
        <input
          className="ad-search"
          type="search"
          placeholder="Search by name, username or email"
          aria-label="Search users"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(0);
          }}
        />
        <select
          aria-label="Filter"
          value={filter}
          onChange={(e) => {
            setParams(e.target.value === "all" ? {} : { filter: e.target.value });
            setPage(0);
          }}
        >
          {FILTERS.map(([v, text, t]) => (
            <option value={v} key={v}>
              {text} ({users.data.filter((u) => t(u, online)).length})
            </option>
          ))}
        </select>
        <button type="button" disabled={!rows.length} onClick={download}>
          Download CSV
        </button>
      </div>
      <div className="ad-card ad-scroll ad-flush">
        <table>
          <thead>
            <tr>
              <th>User</th>
              <th>Fields</th>
              <th>Onboarding</th>
              <th>Joined</th>
              <th>Last active</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((u) => (
              <tr key={u.id} className="ad-click" onClick={() => navigate(`/users/${u.id}`)}>
                <td>
                  <div className="ad-person">
                    <Avatar name={nameOf(u)} online={online.has(u.id)} />
                    <div>
                      <Link to={`/users/${u.id}`} onClick={(e) => e.stopPropagation()}>
                        {nameOf(u)}
                      </Link>
                      <small>{u.email}</small>
                    </div>
                  </div>
                </td>
                <td>{u.fields?.join(", ") || "-"}</td>
                <td>
                  <span className={"ad-badge" + (u.blocked ? " bad" : u.onboarded ? " good" : "")}>
                    {u.blocked ? "Blocked" : u.onboarded ? "Done" : "Not finished"}
                  </span>
                </td>
                <td>{when(u.created_at)}</td>
                <td>{online.has(u.id) ? "Online now" : when(u.last_active)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!shown.length && <p className="ad-empty">No users match this.</p>}
      </div>
      {rows.length > 50 && (
        <div className="ad-tools">
          <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          <button type="button" disabled={(page + 1) * 50 >= rows.length} onClick={() => setPage(page + 1)}>
            Next
          </button>
        </div>
      )}
    </Page>
  );
}

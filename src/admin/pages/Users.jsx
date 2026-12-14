import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Page from "../Page";
import { useRpc, when } from "../useRpc";

const FILTERS = [
  ["all", "All users"],
  ["new", "Joined this week"],
  ["inactive7", "Inactive 7+ days"],
  ["inactive30", "Inactive 30+ days"],
  ["blocked", "Blocked"],
];

export default function Users() {
  const [params, setParams] = useSearchParams();
  const filter = params.get("filter") ?? "all";
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const state = useRpc("admin_users", { p_search: search, p_filter: filter, p_offset: offset });
  const rows = state.data?.rows ?? [];
  const total = state.data?.total ?? 0;

  return (
    <Page title="Users" text={`${total} found`} state={{ error: state.error }}>
      <div className="ad-tools">
        <input
          type="search"
          placeholder="Name, username or email"
          aria-label="Search users"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setOffset(0);
          }}
        />
        <select
          aria-label="Filter"
          value={filter}
          onChange={(e) => {
            setParams({ filter: e.target.value });
            setOffset(0);
          }}
        >
          {FILTERS.map(([v, label]) => (
            <option value={v} key={v}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div className="ad-card ad-scroll">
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
            {rows.map((u) => (
              <tr key={u.id}>
                <td>
                  <Link to={`/users/${u.id}`}>{u.full_name || u.username || "No name"}</Link>
                  <small>
                    {u.email}
                    {u.blocked && " · blocked"}
                  </small>
                </td>
                <td>{u.fields?.join(", ") || "-"}</td>
                <td>{u.onboarded ? "Done" : "Not finished"}</td>
                <td>{when(u.created_at)}</td>
                <td>{when(u.last_active)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="ad-tools">
        <button type="button" disabled={offset === 0} onClick={() => setOffset(offset - 50)}>
          Previous
        </button>
        <button type="button" disabled={offset + 50 >= total} onClick={() => setOffset(offset + 50)}>
          Next
        </button>
      </div>
    </Page>
  );
}

import { useState } from "react";
import Page from "../Page";
import { runRpc, useRpc } from "../useRpc";

const STATUS = ["pending", "open", "planned", "in_progress", "done"];

export default function Manage() {
  const state = useRpc("admin_manage");
  const [title, setTitle] = useState("");

  async function saveFeature(f) {
    const r = await runRpc("admin_save_feature", {
      p_id: f.id ?? null,
      p_title: f.title,
      p_desc: f.description ?? null,
      p_status: f.status,
    });
    if (r.ok) state.reload();
    return r.ok;
  }

  async function price(item) {
    const v = window.prompt(`New price for ${item.id}`, item.price);
    if (!v || !/^[1-9]\d*$/.test(v)) return;
    const r = await runRpc("admin_set_price", { p_id: item.id, p_price: Number(v) });
    if (r.ok) state.reload();
  }

  return (
    <Page title="Manage" text="Feature voting and coin shop prices." state={state}>
      <section className="ad-card">
        <h2>Feature voting</h2>
        <form
          className="ad-tools"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await saveFeature({ title, status: "open" })) setTitle("");
          }}
        >
          <input placeholder="New feature" aria-label="New feature" required minLength={3} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
          <button type="submit">Add</button>
        </form>
        {(state.data?.features ?? []).map((f) => (
          <div className="ad-row" key={f.id}>
            <span>
              {f.title} ({f.votes} votes)
            </span>
            <select aria-label={`Status of ${f.title}`} value={f.status} onChange={(e) => saveFeature({ ...f, status: e.target.value })}>
              {STATUS.map((s) => (
                <option key={s} value={s}>
                  {s.replace("_", " ")}
                </option>
              ))}
            </select>
          </div>
        ))}
      </section>
      <section className="ad-card">
        <h2>Coin shop</h2>
        {(state.data?.shop ?? []).map((item) => (
          <div className="ad-row" key={item.id}>
            <span>
              {item.id} · {item.kind}
            </span>
            <button type="button" onClick={() => price(item)}>
              {item.price} coins
            </button>
          </div>
        ))}
      </section>
    </Page>
  );
}

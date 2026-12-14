import "./Shop.css";
import { useCallback, useEffect, useState } from "react";
import Sidebar from "../Sidebar";
import BotSvg from "../devbot/BotSvg.jsx";
import Badge from "../../shop/Badge.jsx";
import { ITEMS, THEMES, shopError } from "../../shop/catalog.js";
import { loadCosmetics } from "../../shop/cosmetics.js";
import { supabase } from "../../supabaseclient.js";
import { useT } from "../../i18n/useT";

const SECTIONS = [
  { title: "Streak badges", note: "Shown next to your name. Reach the streak first, then buy it.", kinds: ["badge"] },
  { title: "Name colours", note: "Seen on your profile, the leaderboard and Community.", kinds: ["namecolor"] },
  { title: "Code editor themes", kinds: ["editor"] },
  { title: "DevBot accessories", kinds: ["hat", "glasses", "phones", "hoodie"] },
  { title: "Profile banners", kinds: ["banner"] },
  { title: "Avatar frames", kinds: ["frame"] },
];

function Coin() {
  return <span className="shop-coin" aria-hidden="true" />;
}

function Preview({ item }) {
  if (item.kind === "badge") return <Badge id={item.id} size={56} />;
  if (item.kind === "namecolor") return <b className={"cz-name shop-name " + item.id}>DevUp</b>;
  if (item.kind === "hoodie") return <BotSvg size={62} wear={{ hoodie: item.id }} />;
  if (item.kind === "editor") {
    const c = THEMES[item.id];
    return (
      <pre className="shop-code" style={{ background: c.bg, color: c.text }} aria-hidden="true">
        <span style={{ color: c.comment }}>{"// hello\n"}</span>
        <span style={{ color: c.keyword }}>const </span>
        <span style={{ color: c.func }}>level</span> = <span style={{ color: c.number }}>7</span>;{"\n"}
        <span style={{ color: c.func }}>log</span>(<span style={{ color: c.string }}>"DevUp"</span>);
      </pre>
    );
  }
  if (item.kind === "banner") return <div className={"cz-banner shop-banner " + item.id} />;
  if (item.kind === "frame") {
    return (
      <span className={"cz-frame " + item.id}>
        <span className="shop-face" />
      </span>
    );
  }
  return <BotSvg head size={96} wear={{ [item.kind]: item.id }} />;
}

export default function Shop() {
  const { t } = useT();
  const [state, setState] = useState(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("shop_state");
    if (error) setFailed(true);
    else setState(data);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function act(key, call) {
    setBusy(key);
    setMessage("");
    const { error } = await call();
    if (error) setMessage(shopError(error));
    await load();
    loadCosmetics();
    setBusy("");
  }

  function buy(item) {
    if (!window.confirm(t(`Spend ${item.price} coins on "${ITEMS[item.id].name}"?`))) return;
    act(item.id, () => supabase.rpc("shop_buy", { p_item: item.id }));
  }

  function restore() {
    const { days, cost } = state.restore;
    if (!window.confirm(t(`Spend ${cost} coins to restore ${days} missed day(s)?`))) return;
    act("restore", () => supabase.rpc("restore_streak"));
  }

  const r = state?.restore;
  const tooMany = r && r.days > r.left;

  return (
    <Sidebar>
      <div className="shop-page">
        <header className="shop-head">
          <div>
            <h1>{t("Coin shop")}</h1>
            <p>{t("Earn coins from daily challenges and the simulator. Coins never buy lessons, exams or certificates.")}</p>
          </div>
          {state && (
            <div className="shop-balance">
              <Coin /> <b>{state.coins}</b> {t("coins")}
            </div>
          )}
        </header>

        {failed && <p className="shop-note" role="alert">{t("Could not load the shop. Please try again.")}</p>}
        {!state && !failed && <p className="shop-note">{t("Loading...")}</p>}
        {message && <p className="shop-note is-error" role="alert">{t(message)}</p>}

        {state && (
          <>
            <section className="shop-card shop-restore">
              <div>
                <h2>{t("Streak restore")}</h2>
                <p>
                  {r.days === 0
                    ? t("Your streak has no gap to repair. If you miss a day, you have 3 days to restore it.")
                    : tooMany
                      ? t(`You missed ${r.days} day(s), but only ${r.left} restore(s) are left this week.`)
                      : t(`You missed ${r.days} day(s). Restore them to get your streak back.`)}
                </p>
                <small>{t(`${r.left} of 3 restores left this week · price goes 150, 300, 600`)}</small>
              </div>
              {r.days > 0 && !tooMany && (
                <button type="button" className="shop-btn is-primary" onClick={restore} disabled={!!busy || state.coins < r.cost}>
                  {t("Restore")} · <Coin /> {r.cost}
                </button>
              )}
            </section>

            {SECTIONS.map((section) => (
              <section key={section.title} className="shop-section">
                <h2>{t(section.title)}</h2>
                {section.note && <p className="shop-sub">{t(section.note)}</p>}
                <div className="shop-grid">
                  {state.items
                    .filter((i) => section.kinds.includes(i.kind) && ITEMS[i.id])
                    .map((item) => {
                      const locked = !item.owned && item.min_streak > state.longest_streak;
                      return (
                        <article key={item.id} className={"shop-card shop-item" + (item.equipped ? " is-on" : "")}>
                          <div className="shop-preview">
                            <Preview item={item} />
                          </div>
                          <h3>{t(ITEMS[item.id].name)}</h3>
                          <p>{t(ITEMS[item.id].about)}</p>
                          {item.owned ? (
                            <button
                              type="button"
                              className="shop-btn"
                              disabled={!!busy}
                              onClick={() =>
                                act(item.id, () => supabase.rpc("shop_equip", { p_slot: item.kind, p_item: item.equipped ? null : item.id }))
                              }
                            >
                              {item.equipped ? t("Take off") : t("Use")}
                            </button>
                          ) : locked ? (
                            <button type="button" className="shop-btn" disabled>
                              {t(`Best streak ${state.longest_streak} / ${item.min_streak}`)}
                            </button>
                          ) : (
                            <button type="button" className="shop-btn is-primary" disabled={!!busy || state.coins < item.price} onClick={() => buy(item)}>
                              <Coin /> {item.price}
                            </button>
                          )}
                        </article>
                      );
                    })}
                </div>
              </section>
            ))}

            <p className="shop-note">{t("You can also boost your own question in Community to the top for 24 hours (250 coins).")}</p>
          </>
        )}
      </div>
    </Sidebar>
  );
}

import "./Shop.css";
import { useCallback, useEffect, useState } from "react";
import Sidebar from "../Sidebar";
import Preview, { Coin } from "../../shop/Preview.jsx";
import { ITEMS, shopError } from "../../shop/catalog.js";
import { loadCosmetics } from "../../shop/cosmetics.js";
import { react } from "../devbot/bus.js";
import { SkeletonList } from "../../motion/Skeleton.jsx";
import { supabase } from "../../supabaseclient.js";
import { useT } from "../../i18n/useT";

const SECTIONS = [
  { title: "Streak badges", note: "Shown next to your name. Reach the streak first, then buy it.", kinds: ["badge"] },
  { title: "Name colours", note: "Seen on your profile, the leaderboard and Community.", kinds: ["namecolor"] },
  { title: "Code editor themes", kinds: ["editor"] },
  { title: "DevBot accessories", kinds: ["hat", "glasses", "phones", "hoodie"] },
  { title: "DevBot skins", note: "A skin replaces the hoodie and hat while you wear it.", kinds: ["skin"] },
  { title: "Message bubbles", kinds: ["bubble"] },
  { title: "Chat backgrounds", kinds: ["chatbg"] },
  { title: "Profile banners", kinds: ["banner"] },
  { title: "Avatar frames", kinds: ["frame"] },
];

export default function Shop() {
  const { t } = useT();
  const [state, setState] = useState(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [fresh, setFresh] = useState(""); // the item bought just now

  useEffect(() => {
    if (!fresh) return undefined;
    const timer = setTimeout(() => setFresh(""), 1800);
    return () => clearTimeout(timer);
  }, [fresh]);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("shop_state");
    if (error) setFailed(true);
    else setState(data);
  }, []);

  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);

  async function act(key, call) {
    setBusy(key);
    setMessage("");
    const { error } = await call();
    if (error) setMessage(shopError(error));
    await load();
    loadCosmetics();
    setBusy("");
    return !error;
  }

  function buy(item) {
    if (!window.confirm(t(`Spend ${item.price} coins on "${ITEMS[item.id].name}"?`))) return;
    act(item.id, () => supabase.rpc("shop_buy", { p_item: item.id })).then((ok) => {
      if (!ok) return;
      setFresh(item.id);
      if (["hat", "glasses", "phones", "hoodie", "skin"].includes(item.kind)) react("bought");
    });
  }

  function restore() {
    const { days, cost } = state.restore;
    const ask = cost === 0 ? `Restore ${days} missed day(s) for free?` : `Spend ${cost} coins to restore ${days} missed day(s)?`;
    if (!window.confirm(t(ask))) return;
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
        {!state && !failed && <SkeletonList count={8} h={190} className="sk-grid" />}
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
                      ? t(`You missed ${r.days} day(s), but only ${r.left} restore(s) are left.`)
                      : t(`You missed ${r.days} day(s). Restore them to get your streak back.`)}
                </p>
                <small>{t(`${r.free_left} of 3 free restores left this month · after that 150, 300, 600 coins (3 a week)`)}</small>
              </div>
              {r.days > 0 && !tooMany && (
                <button type="button" className="shop-btn is-primary" onClick={restore} disabled={!!busy || state.coins < r.cost}>
                  {r.cost === 0 ? t("Restore for free") : <>{t("Restore")} · <Coin /> {r.cost}</>}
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
                        <article key={item.id} className={"shop-card shop-item" + (item.equipped ? " is-on" : "") + (fresh === item.id ? " just-bought" : "")}>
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

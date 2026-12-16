// Buy a shop item for another learner, opened from their profile.
import { useCallback, useEffect, useState } from "react";
import Preview, { Coin } from "./Preview.jsx";
import { ITEMS, shopError } from "./catalog.js";
import { supabase } from "../supabaseclient.js";
import { useT } from "../i18n/useT";

export default function GiftModal({ to, name, onClose }) {
  const { t } = useT();
  const [data, setData] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [amount, setAmount] = useState("50");

  const load = useCallback(async () => {
    const res = await supabase.rpc("gift_options", { p_to: to });
    if (res.error) setMessage(shopError(res.error));
    else setData(res.data);
  }, [to]);

  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function send(item) {
    if (!window.confirm(t(`Send "${ITEMS[item.id].name}" to ${name} for ${item.price} coins?`))) return;
    setBusy(true);
    setMessage("");
    const { error } = await supabase.rpc("gift_item", { p_to: to, p_item: item.id });
    setMessage(error ? shopError(error) : "Gift sent.");
    await load();
    setBusy(false);
  }

  async function sendCoins(e) {
    e.preventDefault();
    const n = Math.floor(Number(amount));
    if (!window.confirm(t(`Send ${n} coins to ${name}?`))) return;
    setBusy(true);
    setMessage("");
    const { error } = await supabase.rpc("send_coins", { p_to: to, p_amount: n });
    setMessage(error ? shopError(error) : "Coins sent.");
    await load();
    setBusy(false);
  }

  return (
    <div className="gift-bg" onClick={onClose}>
      <div className="gift-box" role="dialog" aria-modal="true" aria-label={t("Send a gift")} onClick={(e) => e.stopPropagation()}>
        <div className="gift-head">
          <div>
            <h2>{t("Send a gift")}</h2>
            {data && (
              <p>
                <Coin /> {data.coins} {t("coins")}
              </p>
            )}
          </div>
          <button type="button" className="shop-btn" onClick={onClose}>
            {t("Close")}
          </button>
        </div>
        {message && <p className="gift-message" role="status">{t(message)}</p>}
        {!data && !message && <p>{t("Loading...")}</p>}
        {data && (
          <form className="gift-coins" onSubmit={sendCoins}>
            <label htmlFor="gift-amount">{t("Send coins")}</label>
            <input id="gift-amount" type="number" min="10" max="500" step="10" required value={amount} onChange={(e) => setAmount(e.target.value)} />
            <button type="submit" className="shop-btn is-primary" disabled={busy}>
              {t("Send")}
            </button>
            <small>{t("10 to 500 coins a day")}</small>
          </form>
        )}
        {data && <h3>{t("Or send an item")}</h3>}
        <div className="shop-grid">
          {data?.items
            .filter((i) => ITEMS[i.id])
            .map((item) => (
              <article key={item.id} className="shop-card shop-item">
                <div className="shop-preview">
                  <Preview item={item} />
                </div>
                <h3>{t(ITEMS[item.id].name)}</h3>
                <p>{t(ITEMS[item.id].about)}</p>
                <button type="button" className="shop-btn is-primary" disabled={busy || data.coins < item.price} onClick={() => send(item)}>
                  <Coin /> {item.price}
                </button>
              </article>
            ))}
        </div>
      </div>
    </div>
  );
}

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "../../supabaseclient.js";
import { useT } from "../../i18n/useT";
import { getState, setPrefs, subscribe } from "./bus.js";

async function save(patch) {
  const { data } = await supabase.auth.getSession();
  const user = data?.session?.user;
  if (!user) return false;
  const { error } = await supabase
    .from("devbot_prefs")
    .upsert({ user_id: user.id, ...patch, updated_at: new Date().toISOString() });
  return !error;
}

export default function DevBotSettings() {
  const { t } = useT();
  const { enabled, name } = useSyncExternalStore(subscribe, getState);
  const [draft, setDraft] = useState(null); // null = not edited
  const [note, setNote] = useState("");
  const card = useRef(null);
  const { hash, key } = useLocation();

  // /settings#devbot: bring this card into view (again once the sections above have loaded)
  useEffect(() => {
    if (hash !== "#devbot") return undefined;
    const show = () => card.current?.scrollIntoView({ block: "center" });
    const timers = [50, 500, 1200].map((ms) => setTimeout(show, ms));
    const stop = () => timers.forEach(clearTimeout);
    // the user took over: don't pull the page back
    window.addEventListener("wheel", stop, { once: true, passive: true });
    window.addEventListener("touchstart", stop, { once: true, passive: true });
    return () => {
      stop();
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchstart", stop);
    };
  }, [hash, key]);

  async function toggle() {
    const next = !enabled;
    setPrefs({ enabled: next, name });
    setNote("");
    if (!(await save({ enabled: next }))) {
      setPrefs({ enabled: !next, name });
      setNote("Could not save. Please try again.");
    }
  }

  async function rename(e) {
    e.preventDefault();
    const next = (draft ?? name).trim();
    if (!(await save({ name: next || null }))) return setNote("Could not save. Please try again.");
    setPrefs({ enabled, name: next });
    setDraft(null);
    setNote("Saved");
  }

  return (
    <div className="settings-card" id="devbot" ref={card}>
      <div className="settings-row">
        <div className="settings-row-text">
          <h4>{t("DevBot")}</h4>
          <p>{t("Your robot buddy in the corner of the screen.")}</p>
        </div>
        <label className="settings-switch">
          <input type="checkbox" aria-label={t("DevBot")} checked={enabled} onChange={toggle} />
          <span className="settings-slider" />
        </label>
      </div>
      <form className="settings-row" onSubmit={rename}>
        <div className="settings-row-text">
          <h4>{t("Robot name")}</h4>
          <p aria-live="polite">{note ? t(note) : t("Give your robot a name.")}</p>
        </div>
        <div className="db-rename">
          <input
            value={draft ?? name}
            maxLength={20}
            placeholder="DevBot"
            aria-label={t("Robot name")}
            onChange={(e) => {
              setDraft(e.target.value);
              setNote("");
            }}
          />
          <button type="submit" disabled={draft === null}>
            {t("Save")}
          </button>
        </div>
      </form>
    </div>
  );
}

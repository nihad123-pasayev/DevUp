import { useSyncExternalStore } from "react";
import { useT } from "../../i18n/useT";
import { INTERVALS, askBreak, getState, restartTime, setBreakPrefs, subscribe } from "./store.js";
import "./BreakReminder.css";

export default function BreakSettings() {
  const { t } = useT();
  const { enabled, minutes } = useSyncExternalStore(subscribe, getState);

  return (
    <div className="settings-card">
      <div className="settings-row">
        <div className="settings-row-text">
          <h4>{t("Break reminder")}</h4>
          <p>{t("Suggests a short break with coffee, breathing or a game.")}</p>
        </div>
        <label className="settings-switch">
          <input
            type="checkbox"
            aria-label={t("Break reminder")}
            checked={enabled}
            onChange={() => {
              restartTime();
              setBreakPrefs({ enabled: !enabled });
            }}
          />
          <span className="settings-slider" />
        </label>
      </div>
      <div className="settings-row">
        <div className="settings-row-text">
          <h4>{t("Remind me every")}</h4>
          <p>{t("Saved on this device.")}</p>
        </div>
        <div className="br-set">
          <select
            aria-label={t("Remind me every")}
            value={minutes}
            disabled={!enabled}
            onChange={(e) => {
              restartTime();
              setBreakPrefs({ minutes: Number(e.target.value) });
            }}
          >
            {INTERVALS.map((n) => (
              <option key={n} value={n}>
                {t("{n} minutes", { n })}
              </option>
            ))}
          </select>
          <button type="button" onClick={() => askBreak(true)}>
            {t("Take a break now")}
          </button>
        </div>
      </div>
    </div>
  );
}

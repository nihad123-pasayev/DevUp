import { useEffect, useState } from "react";
import { supabase } from "../../supabaseclient.js";
import { useT } from "../../i18n/useT";
import { forgetRestRows } from "./restCalendar.js";
import "./RestDays.css";

const MAX = 3;
// 0 = Sunday, the list starts on Monday
const WEEK = [[1, "Mon"], [2, "Tue"], [3, "Wed"], [4, "Thu"], [5, "Fri"], [6, "Sat"], [0, "Sun"]];

export default function RestDays() {
  const { t } = useT();
  const [days, setDays] = useState(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    supabase.rpc("get_my_streak").then(({ data }) => setDays(data?.days ?? null));
  }, []);

  if (!days) return null;

  const toggle = async (day) => {
    const next = days.includes(day) ? days.filter((d) => d !== day) : [...days, day];
    setBusy(true);
    const { error } = await supabase.rpc("set_rest_days", { p_days: next });
    setBusy(false);
    if (error) {
      setNote("Could not save. Please try again.");
      return;
    }
    forgetRestRows();
    setDays(next);
    setNote("Saved. The change applies from tomorrow.");
  };

  return (
    <div className="settings-card">
      <div className="settings-row rd-row">
        <div className="settings-row-text">
          <h4>{t("Rest days")}</h4>
          <p>{t("Choose up to 3 days a week. Missing them will not break your streak.")}</p>
          {note && <p role="status">{t(note)}</p>}
        </div>
        <div className="rd-days">
          {WEEK.map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={days.includes(id) ? "rd-on" : undefined}
              aria-pressed={days.includes(id)}
              disabled={busy || (!days.includes(id) && days.length >= MAX)}
              onClick={() => toggle(id)}
            >
              {t(label)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

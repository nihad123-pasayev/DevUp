import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import logo from "/photos/logo.png";
import { supabase } from "../supabaseclient";
import "./secondsignup.css";
import { useT } from "../i18n/useT";

const icons = {
  web: <path d="M8 7l-5 5 5 5M16 7l5 5-5 5" />,
  backend: (
    <>
      <rect x="3" y="4" width="18" height="6" rx="1.5" />
      <rect x="3" y="14" width="18" height="6" rx="1.5" />
      <path d="M7 7h.01M7 17h.01" />
    </>
  ),
  mobile: (
    <>
      <rect x="7" y="2" width="10" height="20" rx="2" />
      <path d="M11 18h2" />
    </>
  ),
  cyber: <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />,
  data: (
    <>
      <ellipse cx="12" cy="5" rx="8" ry="3" />
      <path d="M4 5v6c0 1.66 3.58 3 8 3s8-1.34 8-3V5" />
      <path d="M4 11v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6" />
    </>
  ),
  ai: (
    <>
      <rect x="7" y="7" width="10" height="10" rx="2" />
      <path d="M9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4" />
      <path d="M12 9.5l.9 1.6 1.6.9-1.6.9-.9 1.6-.9-1.6-1.6-.9 1.6-.9z" />
    </>
  ),
  cloud: <path d="M7 18a4 4 0 010-8 5 5 0 019.5-1A4.5 4.5 0 0117 18z" />,
};

const steps = [
  {
    key: "fields",
    q: "What do you want to learn?",
    s: "Pick one or more fields. You can change this later.",
    multi: true,
    grid: true,
    opts: [
      { label: "Web", icon: icons.web },
      { label: "Backend", icon: icons.backend },
      { label: "Mobile", icon: icons.mobile },
      { label: "Cybersecurity", icon: icons.cyber },
      { label: "Data", icon: icons.data },
      { label: "Artificial Intelligence", icon: icons.ai },
      { label: "DevOps & Cloud", icon: icons.cloud },
    ],
  },
  {
    key: "known",
    q: "What do you already know?",
    s: "Tick only the topics you know well. They become optional, not locked.",
    opts: [],
  },
  {
    key: "time",
    q: "How much time can you spend daily?",
    s: "Optional. We will use it to pace your roadmap.",
    optional: true,
    opts: [
      { label: "15 minutes", desc: "A little every day" },
      { label: "30 minutes", desc: "Steady progress" },
      { label: "1 hour", desc: "Serious learning" },
      { label: "2+ hours", desc: "Full speed" },
    ],
  },
];

const unitsOf = (roadmap) =>
  (roadmap.stages || [])
    .filter((x) => x.kind === "learning" && !/^additional/i.test(x.title))
    .sort((a, b) => a.position - b.position);

export default function Secondsignup() {
  const { t } = useT();
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  // Settings opens this page as ?edit=known to change only the ticked topics
  const [params] = useSearchParams();
  const editing = params.get("edit") === "known";
  const [step, setStep] = useState(editing ? 1 : 0);
  const [answers, setAnswers] = useState({ fields: [], time: [] });
  const [loaded, setLoaded] = useState({ key: "", list: [] });
  const [tab, setTab] = useState(null);
  const [known, setKnown] = useState(() => new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) navigate("/login");
      else setUser(data.session.user);
    });
  }, [navigate]);

  useEffect(() => {
    if (!user) return;
    let off = false;
    (async () => {
      const [profile, saved] = await Promise.all([
        supabase.from("profiles").select("fields").eq("id", user.id).maybeSingle(),
        supabase.from("user_known_stages").select("stage_id").eq("user_id", user.id),
      ]);
      if (off) return;
      if (profile.data?.fields?.length) setAnswers((a) => ({ ...a, fields: profile.data.fields }));
      setKnown(new Set((saved.data ?? []).map((r) => r.stage_id)));
    })();
    return () => {
      off = true;
    };
  }, [user]);

  const fieldsKey = answers.fields.join("|");
  useEffect(() => {
    if (!user || !fieldsKey) return;
    let off = false;
    const names = fieldsKey.split("|");
    supabase
      .from("roadmaps")
      .select("id, field, title, stages(id, title, kind, position, lessons(id))")
      .in("field", names)
      .then(({ data, error: loadError }) => {
        if (off) return;
        if (loadError) return setError(loadError.message);
        data.sort(
          (a, b) => names.indexOf(a.field) - names.indexOf(b.field) || a.title.localeCompare(b.title),
        );
        setLoaded({ key: fieldsKey, list: data });
      });
    return () => {
      off = true;
    };
  }, [user, fieldsKey]);

  // null while the roadmaps of the chosen fields are loading
  const roadmaps = fieldsKey && loaded.key === fieldsKey ? loaded.list : null;

  if (!user) return null;

  const current = steps[step];
  const selected = answers[current.key];
  const isKnown = current.key === "known";
  const canContinue = current.optional || isKnown || selected.length > 0;
  const shown = roadmaps?.find((r) => r.id === tab) ?? roadmaps?.[0];
  const tabName = (r) =>
    roadmaps.filter((x) => x.field === r.field).length > 1
      ? r.title.replace(" Roadmap", "")
      : r.field;

  const toggleKnown = (id) =>
    setKnown((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  // replaces the ticks of the listed roadmaps only
  const saveKnown = async () => {
    if (!roadmaps) return null;
    const ids = roadmaps.flatMap(unitsOf).map((u) => u.id);
    const { error: clearError } = await supabase
      .from("user_known_stages")
      .delete()
      .eq("user_id", user.id)
      .in("stage_id", ids);
    if (clearError) return clearError;
    const rows = ids.filter((id) => known.has(id)).map((id) => ({ user_id: user.id, stage_id: id }));
    if (!rows.length) return null;
    const { error: addError } = await supabase.from("user_known_stages").insert(rows);
    return addError;
  };

  const choose = (label) => {
    setAnswers((prev) => {
      const list = prev[current.key];
      if (current.multi) {
        return {
          ...prev,
          [current.key]: list.includes(label)
            ? list.filter((x) => x !== label)
            : [...list, label],
        };
      }
      return { ...prev, [current.key]: [label] };
    });
  };

  const finish = async () => {
    setSaving(true);
    setError("");
    let saveError = await saveKnown();
    if (!saveError && !editing) {
      ({ error: saveError } = await supabase.from("profiles").upsert({
        id: user.id,
        full_name: user.user_metadata?.full_name ?? null,
        // "Skip" must not wipe what an older account already had
        ...(answers.fields.length && { fields: answers.fields }),
        ...(answers.time.length && { daily_time: answers.time[0] }),
        onboarded: true,
      }));
    }
    setSaving(false);
    if (saveError) setError(saveError.message);
    else if (editing) navigate("/settings");
    else setDone(true);
  };

  const next = () => (editing || step === steps.length - 1 ? finish() : setStep(step + 1));

  return (
    <div className="onboarding">
      <div className="top">
        <div className="brand">
          <img src={logo} alt="" />
          <span>
            Dev
            <b>
              <svg
                viewBox="0 -20 68 120"
                aria-hidden="true"
                style={{ height: "1.2em", verticalAlign: "0", margin: "0 0.02em 0 0.03em", overflow: "visible" }}
              >
                <path d="M10 28V70.5A21 21 0 0 0 52 70.5V10" fill="none" stroke="currentColor" strokeWidth="19" />
                <path d="M30 12L52 -16L74 12Z" fill="currentColor" />
              </svg>
              p
            </b>
          </span>
        </div>
        {!done && !editing && (
          <button
            className="skip"
            type="button"
            onClick={finish}
            disabled={saving}
          >{t("secondsignup.skip_for_now")}</button>
        )}
      </div>

      <main className="wrap">
        {done ? (
          <div className="done">
            <div className="tick">
              <svg viewBox="0 0 24 24">
                <path d="M5 12l5 5 9-10" />
              </svg>
            </div>
            <h1>{t("secondsignup.you_are_all_set")}</h1>
            <p className="sub">{t("secondsignup.your_roadmap_is_ready_time")}</p>

            <Link className="btn primary" to="/">{t("secondsignup.go_to_dashboard")}</Link>
          </div>
        ) : (
          <>
            {!editing && (
              <>
                <div className="progress">
                  {steps.map((_, i) => (
                    <i key={i} className={i <= step ? "on" : ""} />
                  ))}
                </div>
                <p className="count">
                  {t("onboarding.step_of", { n: step + 1, total: steps.length })}
                </p>
              </>
            )}
            <h1>{t(current.q)}</h1>
            <p className="sub">{t(current.s)}</p>

            {isKnown && (
              <>
                {!roadmaps && !error && <p className="sub">{t("Loading...")}</p>}
                {roadmaps?.length > 1 && (
                  <div className="known-tabs">
                    {roadmaps.map((r) => {
                      const count = unitsOf(r).filter((u) => known.has(u.id)).length;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          className={r.id === shown.id ? "known-tab on" : "known-tab"}
                          aria-pressed={r.id === shown.id}
                          onClick={() => setTab(r.id)}
                        >
                          {t(tabName(r))}
                          {count > 0 && ` · ${count}`}
                        </button>
                      );
                    })}
                  </div>
                )}
                {roadmaps && (
                  <>
                    <button type="button" className="known-zero" onClick={() => setKnown(new Set())}>
                      {t("I'm starting from zero")}
                    </button>
                    <div className="opts units">
                      {unitsOf(shown ?? {}).map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          className={known.has(u.id) ? "opt sel" : "opt"}
                          aria-pressed={known.has(u.id)}
                          onClick={() => toggleKnown(u.id)}
                        >
                          <div>
                            <b>{t(u.title)}</b>
                            <span>
                              {u.lessons.length} {t("lessons")}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                    <p className="known-note">
                      {t("You can change these choices in Settings. For the certificate you still pass every unit quiz, the project and the final exam.")}
                    </p>
                  </>
                )}
              </>
            )}

            <div className={current.grid ? "opts grid" : "opts"}>
              {current.opts.map((o) => (
                <button
                  key={o.label}
                  type="button"
                  className={selected.includes(o.label) ? "opt sel" : "opt"}
                  aria-pressed={selected.includes(o.label)}
                  onClick={() => choose(o.label)}
                >
                  {o.icon && (
                    <i>
                      <svg viewBox="0 0 24 24">{t(o.icon)}</svg>
                    </i>
                  )}
                  <div>
                    <b>{t(o.label)}</b>
                    {o.desc && <span>{t(o.desc)}</span>}
                  </div>
                </button>
              ))}
            </div>

            {error && <p className="form-error">{t(error)}</p>}

            <div className="nav">
              {step > 0 && (
                <button
                  className="btn"
                  type="button"
                  onClick={() => (editing ? navigate("/settings") : setStep(step - 1))}
                >{t("secondsignup.back")}</button>
              )}
              <button
                className="btn primary"
                type="button"
                onClick={next}
                disabled={!canContinue || saving || (isKnown && !roadmaps)}
              >
                {editing || step === steps.length - 1
                  ? saving
                    ? t("Saving...")
                    : t(editing ? "Save" : "Finish")
                  : t("Continue")}
              </button>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

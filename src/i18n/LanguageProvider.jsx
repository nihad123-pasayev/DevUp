import { setContentLang } from "./contentTranslate";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../supabaseclient.js";
import { LanguageContext } from "./LanguageContext";
import { translate, LANGS } from "./translate";

const STORAGE_KEY = "devup-lang";

function readStored() {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return LANGS.includes(v) ? v : "en";
  } catch {
    return "en";
  }
}

function store(lang) {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // storage can be blocked, the choice then lasts until the page closes
  }
}

export default function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(readStored);

  useEffect(() => {
    // Dərs/quiz/lab mətni bazadan ingiliscə gəlir. html lang="az" olsa, Chrome səhifəni
    // artıq Azərbaycanca sayıb "Translate" təklif etmir. Ona görə həmişə "en" qalır.
    document.documentElement.lang = "en";
    setContentLang(lang);
  }, [lang]);

  // After sign in, use the language saved on the profile (if the user chose one)
  useEffect(() => {
    let cancelled = false;

    async function syncFromProfile(userId) {
      const { data } = await supabase
        .from("profiles")
        .select("language")
        .eq("id", userId)
        .maybeSingle();
      if (cancelled || !data || !LANGS.includes(data.language)) return;
      setLangState(data.language);
      store(data.language);
    }

    supabase.auth.getSession().then(({ data }) => {
      if (data.session) syncFromProfile(data.session.user.id);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session) {
        setTimeout(() => syncFromProfile(session.user.id), 0);
      }
    });

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  const setLang = useCallback(async (next) => {
    if (!LANGS.includes(next)) return;
    setLangState(next);
    store(next);
    const { data } = await supabase.auth.getSession();
    if (data.session) {
      await supabase
        .from("profiles")
        .update({ language: next })
        .eq("id", data.session.user.id);
    }
  }, []);

  const t = useCallback((key, vars) => translate(lang, key, vars), [lang]);
  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  );
}

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../supabaseclient.js";
import { ThemeContext, THEMES } from "./ThemeContext";

const STORAGE_KEY = "devup-theme";

function readStored() {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return THEMES.includes(v) ? v : "light";
  } catch {
    return "light";
  }
}

function store(theme) {
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // storage can be blocked, the choice then lasts until the page closes
  }
}

export default function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(readStored);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // After sign in, use the theme saved on the profile (if the user chose one)
  useEffect(() => {
    let cancelled = false;

    async function syncFromProfile(userId) {
      const { data } = await supabase
        .from("profiles")
        .select("theme")
        .eq("id", userId)
        .maybeSingle();
      if (cancelled || !data || !THEMES.includes(data.theme)) return;
      setThemeState(data.theme);
      store(data.theme);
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

  const setTheme = useCallback(async (next) => {
    if (!THEMES.includes(next)) return;
    setThemeState(next);
    store(next);
    const { data } = await supabase.auth.getSession();
    if (data.session) {
      await supabase
        .from("profiles")
        .update({ theme: next })
        .eq("id", data.session.user.id);
    }
  }, []);

  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

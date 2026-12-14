import { useSyncExternalStore } from "react";

const media = () => window.matchMedia("(prefers-color-scheme: dark)");

function subscribe(onChange) {
  const watcher = new MutationObserver(onChange);
  watcher.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  const q = media();
  q.addEventListener("change", onChange);
  return () => {
    watcher.disconnect();
    q.removeEventListener("change", onChange);
  };
}

const isDark = () => {
  const theme = document.documentElement.dataset.theme;
  return theme === "dark" || (theme === "system" && media().matches);
};

/* True when the page is drawn dark right now (same rules as index.css). */
export const useDarkTheme = () => useSyncExternalStore(subscribe, isDark, () => false);

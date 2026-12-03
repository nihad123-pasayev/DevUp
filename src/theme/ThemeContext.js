import { createContext } from "react";

export const THEMES = ["light", "dark", "system"];

export const ThemeContext = createContext({
  theme: "light",
  setTheme: () => {},
});

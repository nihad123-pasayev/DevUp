import { createContext } from "react";
import { translate } from "./translate";

export const LanguageContext = createContext({
  lang: "en",
  setLang: () => {},
  t: (key, vars) => translate("en", key, vars),
});

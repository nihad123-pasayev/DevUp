import en from "./en";
import az from "./az";
import ru from "./ru";
import tr from "./tr";

export const LANGS = ["en", "az", "ru", "tr"];

const dictionaries = { en, az, ru, tr };

// translate("az", "greeting", { name: "Nihad" }) replaces {name} in the text
export function translate(lang, key, vars) {
  const dict = dictionaries[lang] || en;
  let text = dict[key] ?? en[key] ?? key;
  if (vars) {
    for (const name of Object.keys(vars)) {
      text = text.split("{" + name + "}").join(String(vars[name]));
    }
  }
  return text;
}

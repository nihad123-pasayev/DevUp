import { useContext } from "react";
import { LanguageContext } from "./LanguageContext";

export function useT() {
  return useContext(LanguageContext);
}

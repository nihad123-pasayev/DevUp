import light from "/photos/logo.png";
import dark from "/photos/logo-dark.png";
import { useDarkTheme } from "./useDarkTheme";

/* The navy part of the logo is lost on dark backgrounds. onDark is for places
   whose background does not follow the site theme. */
export default function Logo({ onDark }) {
  const themeDark = useDarkTheme();
  return <img src={(onDark ?? themeDark) ? dark : light} alt="" />;
}

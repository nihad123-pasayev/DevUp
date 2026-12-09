import { useState } from "react";
import { useT } from "../../i18n/useT";

/* Long text is cut after `limit` characters with a "more" button. */
export default function ExpandText({ text, className, limit = 120 }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const long = text.length > limit;
  return (
    <p className={className}>
      {long && !open ? text.slice(0, limit).trimEnd() + "… " : text}
      {long && (
        <>
          {" "}
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            style={{ background: "none", border: 0, padding: 0, cursor: "pointer", color: "#5b6b84", font: "inherit", fontWeight: 600 }}
          >
            {open ? t("less") : t("more")}
          </button>
        </>
      )}
    </p>
  );
}

import { useEffect, useState } from "react";
import { supabase } from "./supabaseclient";
import "./SiteBanner.css";

/* A short notice set from the admin panel. Closing it hides that message until a new one. */
export default function SiteBanner() {
  const [text, setText] = useState("");

  useEffect(() => {
    let off = false;
    supabase
      .from("site_banner")
      .select("message, active")
      .maybeSingle()
      .then(({ data }) => {
        if (off || !data?.active || !data.message) return;
        let closed = null;
        try {
          closed = sessionStorage.getItem("devup-banner");
        } catch {
          // storage can be blocked; show the banner then
        }
        if (closed !== data.message) setText(data.message);
      });
    return () => {
      off = true;
    };
  }, []);

  if (!text) return null;
  return (
    <div className="site-banner" role="status">
      <p>{text}</p>
      <button
        type="button"
        aria-label="Close"
        onClick={() => {
          try {
            sessionStorage.setItem("devup-banner", text);
          } catch {
            // nothing to remember then
          }
          setText("");
        }}
      >
        ×
      </button>
    </div>
  );
}

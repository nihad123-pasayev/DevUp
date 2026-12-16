import { useEffect, useRef, useState } from "react";
import { supabase } from "./supabaseclient";
import "./SiteBanner.css";

/* Maintenance screen switched on from the admin panel. It covers the whole site until turned off. */
export default function SiteBanner() {
  const [text, setText] = useState("");
  const box = useRef(null);

  useEffect(() => {
    let off = false;
    const load = () =>
      supabase
        .from("site_banner")
        .select("message, active")
        .maybeSingle()
        .then(({ data, error }) => {
          if (!off && !error) setText(data?.active ? data.message : "");
        });
    load();
    const timer = setInterval(load, 60000);
    return () => {
      off = true;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    // A modal dialog sits above every other window and blocks clicks and keys behind it.
    if (text && !box.current.open) box.current.showModal();
  }, [text]);

  if (!text) return null;
  return (
    <dialog
      className="maintenance"
      ref={box}
      aria-label={text}
      onCancel={(e) => e.preventDefault()}
      onClose={(e) => e.currentTarget.showModal()}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
      </svg>
      <p>{text}</p>
    </dialog>
  );
}

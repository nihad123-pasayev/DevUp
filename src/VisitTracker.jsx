// Records which page was opened, for the Visitors page of the admin panel.
import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "./supabaseclient.js";

const KEY = "devup-visitor";

function visitorId() {
  try {
    let id = localStorage.getItem(KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

function source() {
  const tag = new URLSearchParams(window.location.search).get("utm_source");
  if (tag) return tag;
  try {
    const host = new URL(document.referrer).hostname;
    return host === window.location.hostname ? "" : host;
  } catch {
    return "";
  }
}

// read once: the address and referrer of the first page the visitor landed on
const cameFrom = typeof window === "undefined" ? "" : source();
let last = "";

export default function VisitTracker() {
  const { pathname } = useLocation();

  useEffect(() => {
    if (window.location.hostname === "localhost") return;
    // automated browsers (deploy screenshots, crawlers) are not visitors
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (navigator.webdriver || /bot|crawl|spider|headless|lighthouse|screenshot/i.test(navigator.userAgent) || /^(Etc\/)?UTC$/.test(zone)) return;
    // ids and codes are dropped, so pages can be counted together
    const path = pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, ":id").replace(/^\/(u|verify)\/.+/, "/$1/:id");
    const id = visitorId();
    if (!id || path === last) return;
    last = path;
    supabase
      .rpc("log_visit", {
        p_visitor: id,
        p_path: path,
        p_source: cameFrom,
        p_device: /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? "Phone" : "Computer",
        p_timezone: zone,
      })
      .then(() => {});
  }, [pathname]);

  return null;
}

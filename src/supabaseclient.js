import { createClient } from "@supabase/supabase-js";
import { isAdminSite } from "./admin/isAdmin.js";

// The admin panel keeps the session in the tab: a refresh stays in, a new opening asks for the code again
if (isAdminSite) {
    try {
        Object.keys(localStorage)
            .filter((k) => k.startsWith("sb-") && k.includes("-auth-token"))
            .forEach((k) => localStorage.removeItem(k));
    } catch {
        // storage can be blocked; there is nothing to clear then
    }
}

export const supabase = createClient(
    import.meta.env.VITE_SUPABASE_URL,
    import.meta.env.VITE_SUPABASE_ANON_KEY,
    isAdminSite && typeof sessionStorage !== "undefined" ? { auth: { storage: sessionStorage } } : undefined
);

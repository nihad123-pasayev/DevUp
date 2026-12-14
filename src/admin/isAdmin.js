// The admin panel is the same code on its own address (the devup-admin Vercel project)
export const isAdminSite =
  typeof window !== "undefined" &&
  (import.meta.env.VITE_ADMIN_APP === "1" || window.location.hostname.startsWith("devup-admin"));

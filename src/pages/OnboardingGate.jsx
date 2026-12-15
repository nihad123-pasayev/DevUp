import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { supabase } from "../supabaseclient";

// Pages that work without finishing registration
const OPEN = ["/secondsignup", "/login", "/signup", "/forgot-password", "/verify", "/a", "/explore"];
export const OAUTH_INTENT = "devup-oauth-intent";

// A signed-in user who has not finished both registration steps is sent to step two.
// A Google/GitHub "log in" by someone who never signed up is sent to the sign-up page.
export default function OnboardingGate({ children }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const done = useRef(null); // id of a user already known to be onboarded
  const [passed, setPassed] = useState(null); // path that may render
  const open = OPEN.some((p) => pathname === p || pathname.startsWith(p + "/"));

  useEffect(() => {
    if (open) return;
    let off = false;

    async function check() {
      const { data } = await supabase.auth.getSession();
      const user = data.session?.user;
      if (!user || done.current === user.id) return !off && setPassed(pathname);

      const { data: profile, error } = await supabase
        .from("profiles")
        .select("onboarded")
        .eq("id", user.id)
        .maybeSingle();
      if (off) return;
      // a failed request must not lock the user out
      if (error || profile?.onboarded) {
        if (!error) done.current = user.id;
        localStorage.removeItem(OAUTH_INTENT);
        return setPassed(pathname);
      }

      const intent = localStorage.getItem(OAUTH_INTENT);
      localStorage.removeItem(OAUTH_INTENT);
      const signedUp = !!profile || !!user.user_metadata?.terms_accepted;
      if (intent === "login" && !signedUp) {
        await supabase.auth.signOut({ scope: "local" });
        return navigate("/signup?new=1", { replace: true });
      }
      if (intent === "signup") await supabase.auth.updateUser({ data: { terms_accepted: true } });
      navigate("/secondsignup", { replace: true });
    }

    check();
    return () => {
      off = true;
    };
  }, [pathname, open, navigate]);

  return open || passed === pathname ? children : null;
}

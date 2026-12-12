import { useEffect, useState } from "react";
import { supabase } from "../../supabaseclient";

// Reputation and coins; read again whenever the mailbox reloads
export default function useStanding(box) {
  const [standing, setStanding] = useState(null);
  useEffect(() => {
    supabase.rpc("sim_standing").then(({ data }) => data && setStanding(data));
  }, [box.mails]);
  return standing;
}

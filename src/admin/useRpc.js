import { useCallback, useEffect, useState } from "react";
import { supabase } from "../supabaseclient";

/* Loads one admin RPC. reload() asks again after a change. */
export function useRpc(name, args) {
  const key = JSON.stringify(args ?? {});
  const [state, setState] = useState({ data: null, error: "", loading: true });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let off = false;
    supabase.rpc(name, JSON.parse(key)).then(({ data, error }) => {
      if (!off) setState({ data, error: error?.message ?? "", loading: false });
    });
    return () => {
      off = true;
    };
  }, [name, key, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}

export async function runRpc(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) {
    window.alert(error.message);
    return { ok: false };
  }
  return { ok: true, data };
}

export const when = (v) =>
  v ? new Date(v).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "Never";

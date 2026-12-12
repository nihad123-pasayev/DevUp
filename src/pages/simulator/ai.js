import { supabase } from "../../supabaseclient";

// Calls the sim-ai function and turns its error answers into a message
export async function askManager(body) {
  const { data, error } = await supabase.functions.invoke("sim-ai", { body });
  if (!error) return data;
  let message = "Your manager did not answer. Try again.";
  try {
    message = (await error.context.json()).error || message;
  } catch {
    /* not a JSON answer */
  }
  return { error: message };
}

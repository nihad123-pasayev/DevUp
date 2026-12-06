// Goal check for the Python sim: the checks run when the learner presses Run code.
export function evaluatePy(step, state) {
  if (!state || !state.ran) return ["Press Run code first. The check uses the result of your program."];
  if (state.code !== state.ranCode) return ["You changed the code after the last run. Press Run code again."];
  if (state.error) return ["Your program stopped with an error: " + state.error.split("\n").pop()];
  return state.failed || [];
}

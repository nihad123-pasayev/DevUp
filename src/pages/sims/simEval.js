// Goal checks for the Log viewer, Inbox and Board sims.

export function evaluateLogs(step, state) {
  const problems = [];
  const flagged = new Set(state?.flags || []);
  const need = new Set(step.flag || []);
  if (need.size) {
    const missed = [...need].filter((id) => !flagged.has(id)).length;
    const extra = [...flagged].filter((id) => !need.has(id)).length;
    if (missed) problems.push(`You have not flagged ${missed} suspicious event${missed > 1 ? "s" : ""} yet.`);
    if (extra > (step.maxExtra ?? 0)) problems.push(`${extra} of the events you flagged look like normal activity. Unflag them.`);
  }
  if (step.chart && step.chart.answer != null) {
    const a = Array.isArray(step.chart.answer) ? step.chart.answer : [step.chart.answer];
    if (state?.bar == null) problems.push("Click the bar in the chart where the attack starts.");
    else if (!a.includes(state.bar)) problems.push("The bar you selected is not where the attack starts.");
  }
  return problems;
}

export function evaluateInbox(step, state) {
  const marks = state?.marks || {};
  const all = step.emails || [];
  const open = all.filter((e) => !marks[e.id]).length;
  const wrong = all.filter((e) => marks[e.id] && marks[e.id] !== e.verdict).length;
  const problems = [];
  if (open) problems.push(`${open} email${open > 1 ? "s are" : " is"} not marked yet.`);
  if (wrong) problems.push(`${wrong} email${wrong > 1 ? "s are" : " is"} marked wrong. Look again at the sender, the links and the headers.`);
  return problems;
}

export function shuffledIds(step) {
  const ids = (step.items || []).map((i) => i.id);
  const h = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const out = [...ids].sort((a, b) => h(a + step.title) - h(b + step.title));
  if (step.mode === "order" && out.join() === (step.answer || []).join()) out.reverse();
  return out;
}

export function evaluateBoard(step, state) {
  if (step.mode === "order") {
    const order = state?.order || shuffledIds(step);
    const wrong = order.filter((id, i) => id !== step.answer[i]).length;
    return wrong ? [`${wrong} item${wrong > 1 ? "s are" : " is"} in the wrong position.`] : [];
  }
  const place = state?.place || {};
  const items = step.items || [];
  const open = items.filter((i) => !place[i.id]).length;
  const wrong = items.filter((i) => place[i.id] && place[i.id] !== step.answer[i.id]).length;
  const problems = [];
  if (open) problems.push(`${open} card${open > 1 ? "s are" : " is"} not placed yet.`);
  if (wrong) problems.push(`${wrong} card${wrong > 1 ? "s are" : " is"} in the wrong group.`);
  return problems;
}

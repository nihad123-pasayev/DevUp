// Typed answers shown under a simulator (the learner must find the value in the sim).
export function evaluateQuestions(step, answers) {
  const problems = [];
  for (const q of step.questions || []) {
    const v = String(answers?.[q.id] ?? "").trim();
    if (!v || !new RegExp(q.answer, "i").test(v)) problems.push(q.fail || `"${q.label}" is not correct yet.`);
  }
  return problems;
}

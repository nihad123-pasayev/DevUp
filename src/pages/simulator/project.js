// The files of one task: what the manager gave, plus the learner's changes (kept in this browser).
export const mainName = (step) => step.main || (step.sim === "python" ? "main.py" : "main.js");

export const starterFiles = (step) => ({ [mainName(step)]: step.starter || "", ...(step.files || {}) });

export const projectKey = (id) => `sim-files:${id}`;

export function readProject(task) {
  const start = starterFiles(task.task.step);
  try {
    const saved = JSON.parse(localStorage.getItem(projectKey(task.id)));
    if (saved) return { ...start, ...saved };
    // single-file work saved before projects existed
    const old = localStorage.getItem(`sim:${task.id}`);
    if (old !== null) start[mainName(task.task.step)] = old;
  } catch {
    /* storage blocked: start from the manager's files */
  }
  return start;
}

export const folderName = (title) => title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "task";

export const readmeOf = (task) => `# ${task.task.title}\n\n${task.task.step.text}\n`;

export const same = (a, b) => Object.keys({ ...a, ...b }).every((k) => a[k] === b[k]);

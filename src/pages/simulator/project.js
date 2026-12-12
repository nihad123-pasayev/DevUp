// The files of one task: what the manager gave, plus the learner's changes
// (saved on the server, with a copy in this browser).
export const mainName = (step) => step.main || (step.sim === "python" ? "main.py" : "main.js");

export const starterFiles = (step) => ({ [mainName(step)]: step.starter || "", ...(step.files || {}) });

export const projectKey = (id) => `sim-files:${id}`;

export function readProject(task) {
  const start = starterFiles(task.task.step);
  const saved = readWork(task);
  return saved.files ? { ...saved.files } : start;
}

// { files, git, pr, board, at }: the newer of the server copy and the browser copy
export function readWork(task) {
  let local = null;
  try {
    local = JSON.parse(localStorage.getItem(projectKey(task.id)));
    // older versions stored the files alone, and Git under its own key
    if (local && !local.at) local = { files: local, at: 1 };
    const git = localStorage.getItem(`sim-git:${task.id}`);
    if (git && !local?.git) local = { ...(local || {}), git: JSON.parse(git), at: local?.at || 1 };
  } catch {
    /* storage blocked */
  }
  const server = task.work;
  return (local?.at || 0) > (server?.at || 0) ? local : server || local || {};
}

export const stamp = () => Date.now();

export const boardColumn = (task) => {
  if (task.solved_at) return "done";
  const work = readWork(task);
  if (Object.keys(work.git?.pushed || {}).length) return "review";
  return work.board || (work.files ? "doing" : "todo");
};

export const folderName = (title) => title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "task";

export const readmeOf = (task) => `# ${task.task.title}\n\n${task.task.step.text}\n`;

export const same = (a, b) => Object.keys({ ...a, ...b }).every((k) => a[k] === b[k]);

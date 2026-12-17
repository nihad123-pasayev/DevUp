// A small Git for a task project: branch, add, commit, push, pull request.
// "files" is always an object { name: content }.
import { same } from "./project";

export const gitInit = (starter) => ({ branch: "main", base: starter, branches: ["main"], staged: null, commits: [], pushed: {} });

const onBranch = (s, b = s.branch) => s.commits.filter((c) => c.branch === b);
const headCode = (s) => onBranch(s).at(-1)?.code ?? s.base;
const changedFiles = (a, b) => Object.keys({ ...a, ...b }).filter((k) => a[k] !== b[k]);

export function prBlocker(s, code) {
  if (s.branch === "main") return "Create a branch first.";
  const last = onBranch(s).at(-1);
  if (!last) return "Commit your work first.";
  if (!same(last.code, code)) return "You have uncommitted changes.";
  if (s.pushed[s.branch] !== last.hash) return "Push your branch first.";
  return "";
}

// The next command the learner should type
export function nextStep(s, code, suggested) {
  if (s.branch === "main") return `git checkout -b ${suggested}`;
  const last = onBranch(s).at(-1);
  if (!same(code, headCode(s))) return s.staged && same(s.staged, code) ? 'git commit -m "Describe your change"' : "git add .";
  if (!last) return "";
  if (s.pushed[s.branch] !== last.hash) return `git push -u origin ${s.branch}`;
  return "";
}

// Everything still needed before a pull request, as one line to paste in the terminal
export function uploadLine(s, code, suggested) {
  const steps = s.branch === "main" ? [`git checkout -b ${suggested}`] : [];
  const changed = !same(code, headCode(s));
  if (changed) steps.push("git add .", 'git commit -m "Describe your change"');
  const last = onBranch(s).at(-1);
  if (changed || (last && s.pushed[s.branch] !== last.hash)) steps.push(`git push -u origin ${s.branch === "main" ? suggested : s.branch}`);
  return steps.join(" && ");
}

const hashOf = (text) => [...text].reduce((h, c) => (h * 33 + c.charCodeAt(0)) >>> 0, 5381).toString(16).padStart(7, "0").slice(0, 7);

function diff(a, b) {
  return changedFiles(a, b)
    .map((name) => {
      const was = (a[name] ?? "").split("\n");
      const is = (b[name] ?? "").split("\n");
      return [`--- ${name}`, ...was.filter((l) => !is.includes(l)).map((l) => `- ${l}`), ...is.filter((l) => !was.includes(l)).map((l) => `+ ${l}`)].join("\n");
    })
    .join("\n");
}

export function gitCommand(s, line, code) {
  const say = (out, state = s) => ({ state, out });
  const [, sub = "", rest = ""] = line.match(/^git(?:\s+(\S+))?\s*(.*)$/) || [];
  const head = headCode(s);
  const staged = s.staged ? changedFiles(head, s.staged) : [];
  const unstaged = changedFiles(s.staged ?? head, code);

  if (sub === "status") {
    const lines = [`On branch ${s.branch}`];
    if (staged.length) lines.push("Changes to be committed:", ...staged.map((f) => `  modified: ${f}`));
    if (unstaged.length) lines.push("Changes not staged for commit:", ...unstaged.map((f) => `  modified: ${f}`));
    if (lines.length === 1) lines.push("nothing to commit, working tree clean");
    return say(lines.join("\n"));
  }
  if (sub === "branch" && !rest) return say(s.branches.map((b) => (b === s.branch ? `* ${b}` : `  ${b}`)).join("\n"));
  if (sub === "checkout" || sub === "switch") {
    const create = rest.match(/^-[bc]\s+(\S+)$/);
    if (create) {
      const name = create[1];
      if (!/^[\w./-]+$/.test(name)) return say(`fatal: '${name}' is not a valid branch name`);
      if (s.branches.includes(name)) return say(`fatal: a branch named '${name}' already exists`);
      return say(`Switched to a new branch '${name}'`, { ...s, branch: name, branches: [...s.branches, name] });
    }
    if (!s.branches.includes(rest)) return say(`error: pathspec '${rest}' did not match any branch`);
    return say(`Switched to branch '${rest}'`, { ...s, branch: rest });
  }
  if (sub === "add") {
    if (rest === "." || rest === "-A") return say("", { ...s, staged: code });
    if (!(rest in code)) return say(`fatal: pathspec '${rest}' did not match any files`);
    return say("", { ...s, staged: { ...(s.staged ?? head), [rest]: code[rest] } });
  }
  if (sub === "commit") {
    const msg = rest.match(/^-m\s+(["'])(.+)\1$/)?.[2].trim();
    if (!msg) return say('Use: git commit -m "what you changed"');
    if (!staged.length) return say("nothing added to commit (use git add)");
    const hash = hashOf(`${s.branch}${s.commits.length}${msg}${s.staged}`);
    return say(`[${s.branch} ${hash}] ${msg}\n ${staged.length} file(s) changed`, { ...s, staged: null, commits: [...s.commits, { branch: s.branch, msg, code: s.staged, hash }] });
  }
  if (sub === "log") {
    const list = [...onBranch(s)].reverse().map((c) => `${c.hash} ${c.msg}`);
    return say([...list, "a1c9f02 Initial commit"].join("\n"));
  }
  if (sub === "diff") return say(diff(s.staged ?? headCode(s), code));
  if (sub === "push") {
    if (s.branch === "main") return say("remote: main is protected. Push a branch and open a pull request.\n ! [remote rejected] main -> main");
    const last = onBranch(s).at(-1);
    if (!last) return say("Nothing to push: commit first.");
    if (s.pushed[s.branch] === last.hash) return say("Everything up-to-date");
    return say(`To origin\n * ${s.branch} -> ${s.branch}\nYou can now open a pull request.`, { ...s, pushed: { ...s.pushed, [s.branch]: last.hash } });
  }
  return say(`git: '${sub}' is not supported here. Try status, branch, checkout -b, add, commit -m, push, log, diff.`);
}

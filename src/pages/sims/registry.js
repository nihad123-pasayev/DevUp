import PCBuilder from "./PCBuilder.jsx";
import { evaluatePC } from "./pcEngine.js";
import NetLab from "./NetLab.jsx";
import { evaluateNet } from "./netEngine.js";
import Shell from "./Shell.jsx";
import { evaluateShell } from "./shellEngine.js";
import LogView from "./LogView.jsx";
import Inbox from "./Inbox.jsx";
import Board from "./Board.jsx";
import PyLab from "./PyLab.jsx";
import { evaluatePy } from "./evaluatePy.js";
import { evaluateQuestions } from "./questions.js";
import { evaluateBoard, evaluateInbox, evaluateLogs } from "./simEval.js";
import SqlLab from "./SqlLab.jsx";
import { evaluateSql } from "./sqlEngine.js";
import SheetLab from "./SheetLab.jsx";
import { evaluateSheet } from "./sheetEngine.js";

export const SIMS = {
  pcbuilder: [PCBuilder, evaluatePC],
  netlab: [NetLab, evaluateNet],
  shell: [Shell, evaluateShell],
  logs: [LogView, evaluateLogs],
  inbox: [Inbox, evaluateInbox],
  board: [Board, evaluateBoard],
  python: [PyLab, evaluatePy],
   sql: [SqlLab, evaluateSql],
   sheet: [SheetLab, evaluateSheet]
};

// All problems for a sim step: its goals plus the typed findings.
export function evaluateSim(step, state, answers) {
  const ev = (SIMS[step.sim] || SIMS.pcbuilder)[1];
  return [...ev(step, state), ...evaluateQuestions(step, answers)];
}

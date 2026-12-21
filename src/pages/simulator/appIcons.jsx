const icon = (color, path) => (
  <svg viewBox="0 0 32 32" aria-hidden="true">
    <rect width="32" height="32" rx="7" fill={color} />
    <path d={path} fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const APP_ICONS = {
  mail: icon("#0b72f5", "M7 10h18v12H7zM7 11l9 7 9-7"),
  tasks: icon("#1f9d6b", "M9 11l2 2 3-4M9 21l2 2 3-4M17 11h7M17 21h7"),
  editor: icon("#6b4fd8", "M12 10l-5 6 5 6M20 10l5 6-5 6"),
  chat: icon("#c0567a", "M8 9h16v11H15l-5 4v-4H8z"),
  calendar: icon("#d9534f", "M8 11h16v13H8zM8 15h16M12 8v5M20 8v5"),
  report: icon("#c07a12", "M10 7h9l4 4v14H10zM13 15h7M13 19h7"),
  career: icon("#0f8a8a", "M9 23v-6M16 23V12M23 23V8"),
  files: icon("#d99a1e", "M6 10h7l3 3h10v10H6z"),
  board: icon("#3b6fd0", "M8 8h4v16H8zM14 8h4v11h-4zM20 8h4v7h-4z"),
  api: icon("#d96a2b", "M7 12h15l-4-4M25 20H10l4 4"),
  sql: icon("#2c7a5b", "M9 10c0-4 14-4 14 0v12c0 4-14 4-14 0zM9 10c0 4 14 4 14 0M9 16c0 4 14 4 14 0"),
  freelance: icon("#0f8a6a", "M8 11h16v12H8zM12 11V8h8v3M8 16h16"),
  soc: icon("#b3261e", "M16 6l9 3v7c0 5-4 8-9 10-5-2-9-5-9-10V9zM12 16l3 3 5-6"),
  linux: icon("#222b3a", "M8 11l5 5-5 5M16 22h8"),
  settings: icon("#5b667a", "M8 11h10M22 11h2M8 21h2M14 21h10M20 8.500v5M12 18.500v5"),
};

const line = (d) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="os-line">
    <path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const SYS_ICONS = {
  search: line("M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4"),
  wifi: line("M2.5 9a15 15 0 0119 0M6 12.5a10 10 0 0112 0M9.5 16a5 5 0 015 0M12 19.5h.01"),
  volume: line("M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11"),
  battery: line("M3 8h16v8H3zM21 11v2M6 11v2M9 11v2M12 11v2"),
  power: line("M12 3v9M7 6.5a8 8 0 1010 0"),
};

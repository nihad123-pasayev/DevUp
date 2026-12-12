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
  linux: icon("#222b3a", "M8 11l5 5-5 5M16 22h8"),
  settings: icon("#5b667a", "M8 11h10M22 11h2M8 21h2M14 21h10M20 8.500v5M12 18.500v5"),
};

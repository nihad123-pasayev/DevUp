export const TEAM_ROLES = [
  "Frontend",
  "Backend",
  "UI/UX Design",
  "Mobile",
  "Data",
  "Cybersecurity",
  "DevOps",
  "AI",
];

export const MAX_TEAM_PEOPLE = 8;

export const EMPTY_TEAM = { ownerRole: "Frontend", roles: {} };

// Ready ideas so nobody has to start from a blank page.
export const TEAM_IDEAS = [
  {
    title: "Cafe ordering website",
    body: "Guests scan a QR code at the table, pick food from the menu and send the order. Staff see new orders on their own screen.",
    roles: ["UI/UX Design", "Frontend", "Backend"],
  },
  {
    title: "Study planner app",
    body: "A mobile app where students add subjects and exam dates and get a daily study plan with reminders.",
    roles: ["UI/UX Design", "Mobile", "Backend"],
  },
  {
    title: "Phishing awareness game",
    body: "A short game that shows emails and messages, and the player decides which ones are traps and why.",
    roles: ["Frontend", "Cybersecurity", "UI/UX Design"],
  },
  {
    title: "Library management system",
    body: "Books, members and loans in one place, with search, due dates and late returns.",
    roles: ["Frontend", "Backend", "Data"],
  },
  {
    title: "Sales dashboard",
    body: "Upload shop sales files and see charts of best products, busy days and monthly totals.",
    roles: ["Data", "Frontend", "Backend"],
  },
];

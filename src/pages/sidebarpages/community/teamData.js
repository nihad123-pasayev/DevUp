// Keep in step with the role checks in the team_posts migrations.
export const TEAM_ROLE_GROUPS = [
  {
    label: "DevUp fields",
    roles: ["Web", "Backend", "Mobile", "Cybersecurity", "Data", "Artificial Intelligence", "DevOps & Cloud"],
  },
  {
    label: "Other roles",
    roles: [
      "Frontend",
      "Full Stack",
      "UI/UX Design",
      "Graphic Design",
      "QA Testing",
      "Game Development",
      "Project Management",
    ],
  },
];

export const MAX_TEAM_PEOPLE = 8;
export const MAX_PER_ROLE = 3;

export const EMPTY_TEAM = { ownerRole: "Frontend", roles: {} };

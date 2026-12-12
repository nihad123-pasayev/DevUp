// Read-only documents every new employee finds on the computer
export const companyDocs = (company, field) => ({
  "Documents/Company/Employee Handbook.md": `# ${company} - Employee Handbook

Team: ${field}
Working days: Monday to Friday

## Daily rhythm
- 10:00 Daily stand-up (see Calendar)
- Check your inbox first, then plan the day in Tasks
- Before you finish, send the Daily Report to your manager

## Deadlines
- Easy task: 2 days. Medium: 3 days. Hard: 4 days.
- Urgent incident: 30 minutes. Stop other work and fix it.

## Asking for help
Ask your manager in Chat. Say what you tried and what you expected.
`,
  "Documents/Company/Coding Standards.md": `# Coding standards

- Use names that say what the value is.
- One function does one job.
- Handle empty input and wrong values.
- Do not change the data a caller passed in unless the task says so.
- Money: round only the final result, to 2 decimals.
- Remove debug output you no longer need.
`,
  "Documents/Company/Git Workflow.md": `# Git workflow

1. git checkout -b fix/short-name   (or feature/short-name)
2. Make the change, press Run
3. git add .
4. git commit -m "Explain what changed"
5. git push -u origin fix/short-name
6. Open a pull request and describe the change

main is protected: nobody pushes to it directly.
`,
});

// Legal documents shown in Settings -> Privacy.
// When you change the text of a document, raise its `version` and update `updated`.

export const LEGAL_DOCS = [
  {
    id: "terms",
    name: "Terms of Service",
    version: "1.0",
    updated: "December 2, 2026",
    intro:
      "These terms explain the rules for using DevUp. By creating an account or using DevUp, you agree to them. If you do not agree, please do not use the service.",
    sections: [
      {
        h: "1. About DevUp",
        p: [
          "DevUp is a learning platform that teaches IT topics from zero through lessons, labs, quizzes, projects and a community. DevUp is run by the DevUp team in Baku, Azerbaijan.",
        ],
      },
      {
        h: "2. Who can use DevUp",
        ul: [
          "You must be at least 13 years old.",
          "The information you give us (such as your email) must be accurate.",
          "One account is for one person. Please do not share your account.",
        ],
      },
      {
        h: "3. Your account",
        p: [
          "You are responsible for what happens in your account. Choose a strong password that you do not use elsewhere, and turn on two-factor authentication in Settings if you can.",
          "If you think someone else is using your account, change your password, sign out of all devices in Settings, and contact us.",
        ],
      },
      {
        h: "4. Using the service",
        p: ["DevUp is for your own learning. You agree not to:"],
        ul: [
          "attack, overload or try to break the service or other people's accounts;",
          "scrape, copy or resell lessons, labs, quizzes or other content in bulk;",
          "use bots or scripts to gain XP, streaks, badges or leaderboard places;",
          "cheat in quizzes, exams or projects, or help others cheat;",
          "upload anything unlawful, harmful, or that you have no right to share.",
        ],
      },
      {
        h: "5. Your content",
        p: [
          "You keep ownership of what you create on DevUp, such as notes, posts, answers and project submissions. Your notes and saved items are private to you. Posts and answers in the community are visible to other users.",
          "To run the service, you give DevUp a non-exclusive licence to store, display and process your content on the platform. This licence ends when you delete the content or your account, except for copies that other users have legitimately quoted or that remain in short-term backups.",
          "You are responsible for your content and for following the Community Guidelines.",
        ],
      },
      {
        h: "6. DevUp content",
        p: [
          "Lessons, labs, quizzes, projects, designs and the DevUp name and logo belong to DevUp or its licensors. You may use them for your own personal, non-commercial learning. You may not copy, publish or sell them without our written permission. Third-party videos and tools keep their own licences.",
        ],
      },
      {
        h: "7. Certificates",
        p: [
          "A DevUp certificate shows that you completed a DevUp roadmap and passed its final exam. It is not an accredited degree or a professional licence.",
          "The name on a certificate is the name on your profile at the moment it is issued. We may revoke a certificate that was obtained by cheating or by breaking these terms.",
        ],
      },
      {
        h: "8. AI assistant",
        p: [
          "The lesson assistant is powered by an AI model. It can make mistakes, so check important information against the lesson and other reliable sources. Do not send passwords, personal data or other sensitive information to the assistant.",
        ],
      },
      {
        h: "9. Availability and changes to the service",
        p: [
          "We work to keep DevUp running, but we cannot promise that it will always be available or free of errors. We may change, pause or remove features and content, for example to fix problems or improve lessons.",
        ],
      },
      {
        h: "10. Ending your account",
        p: [
          "You can delete your account at any time in Settings. This permanently deletes your data (see the Privacy Policy). We may suspend or close an account that seriously or repeatedly breaks these terms or the Community Guidelines, and we will explain why when we can.",
        ],
      },
      {
        h: "11. Our responsibility",
        p: [
          "DevUp is provided \"as is\". To the extent the law allows, DevUp is not responsible for indirect or consequential losses, such as lost opportunities or lost data, arising from using the service. Nothing in these terms limits any right or liability that cannot be limited by law.",
        ],
      },
      {
        h: "12. Changes to these terms",
        p: [
          "We may update these terms. When the changes matter, we will tell you in DevUp before they start. The version number and date at the top show which text is current. If you keep using DevUp after a change starts, you accept the new terms.",
        ],
      },
      {
        h: "13. Governing law and contact",
        p: [
          "These terms are governed by the laws of the Republic of Azerbaijan. Questions about these terms: devup.team.az@gmail.com.",
        ],
      },
    ],
  },

  {
    id: "privacy",
    name: "Privacy Policy",
    version: "1.0",
    updated: "January 2, 2027",
    intro:
      "This policy explains what personal data DevUp collects, why, who sees it, how long we keep it, and what control you have. We try to collect only what the service needs.",
    sections: [
      {
        h: "1. Who we are",
        p: [
          "DevUp is run by the DevUp team in Baku, Azerbaijan, and is the controller of your data. Contact for anything about your data: devup.team.az@gmail.com.",
        ],
      },
      {
        h: "2. What we collect",
        ul: [
          "Account data: email address, sign-in method, and your password (stored only as a secure hash, never as plain text). If you sign in with Google or GitHub, we receive your email and basic profile details from them.",
          "Profile data you choose to add: full name, username, bio, country, profile photo, and links to GitHub, LinkedIn or a website. Your time zone is saved so streaks and daily goals use your local day.",
          "Learning setup: the fields you picked, the topics you marked as known and your daily time from onboarding.",
          "Learning activity: lessons completed, quiz attempts and results, projects, certificates, XP, streaks and badges (these are calculated from your activity), and the time you spend actively on lesson, project and exam pages.",
          "Your content: notes, saved items, collections, community posts, answers, likes and votes.",
          "Notifications and preferences: the in-app notifications we send you and your notification settings.",
          "Visit statistics: which pages were opened, when, the site you came from, device type, time zone and a random ID kept in your browser (linked to your account if you are signed in). Deleted after 90 days.",
          "Technical data: basic logs such as IP address, browser type and time of requests, created by our hosting and security systems.",
        ],
      },
      {
        h: "3. Why we use your data",
        ul: [
          "to create and secure your account and sign you in;",
          "to provide lessons, track your progress, calculate XP and streaks, show leaderboards and issue certificates;",
          "to show your profile and community posts to other users as you choose;",
          "to send notifications you have turned on and emails that are needed for your account or certificates;",
          "to prevent abuse and cheating, fix problems and improve DevUp;",
          "to answer your questions and requests.",
        ],
      },
      {
        h: "4. AI assistant",
        p: [
          "When you use the lesson assistant, the lesson text and the messages you type are sent to Google's Gemini API to generate an answer. We do not send your email or profile to it. Please do not type personal or sensitive information into the assistant.",
        ],
      },
      {
        h: "5. Who processes your data",
        p: [
          "We do not sell your personal data and we do not show advertising. We use these service providers to run DevUp:",
        ],
        ul: [
          "Supabase: database, sign-in, file storage and server functions.",
          "Vercel: hosting of the website.",
          "Google: Google sign-in, the Gemini AI service, and Gmail for sending certificate emails.",
          "GitHub: GitHub sign-in, if you use it.",
        ],
      },
      {
        h: "6. What other people can see",
        ul: [
          "Leaderboards show your first name and the first letter of your surname, with your XP and streak. You can hide your name in Settings > Privacy, and then you appear as \"Anonymous learner\".",
          "Leaderboards show your name or username and your XP.",
          "Your profile fields (name, username, bio, country, photo, links) are shown only where DevUp displays profiles.",
          "Your email, notes, saved items and detailed progress are private to you.",
        ],
      },
      {
        h: "7. How long we keep data",
        ul: [
          "Account and learning data are kept until you delete your account.",
          "In-app notifications are deleted automatically after 7 days.",
          "When you delete your account, your account, profile, progress, notes, posts, certificates and profile photo are deleted. Copies in system backups disappear when those backups are overwritten on their normal schedule.",
          "We may keep limited records if the law requires us to, or to prevent abuse.",
        ],
      },
      {
        h: "8. Your choices and rights",
        p: ["You decide what you share and can use these tools in Settings at any time:"],
        ul: [
          "Edit your profile and links (Settings > Profile).",
          "Change your email, password and two-factor authentication, or disconnect Google or GitHub (Settings > Account).",
          "Download a copy of your data (Settings > Account > Export your data).",
          "Reset your learning progress or delete your account permanently (Settings > Account > Danger zone).",
          "Turn notification types on or off (Settings > Notifications).",
          "Hide your name on leaderboards (Settings > Privacy).",
        ],
      },
      {
        h: "9. Security",
        p: [
          "Connections to DevUp are encrypted. Data access rules in our database let each user reach only their own private data, and sensitive actions can require two-factor authentication. No system is perfectly secure, so please use a strong, unique password.",
        ],
      },
      {
        h: "10. International transfers",
        p: [
          "Our providers may process data in countries other than yours, including in the European Union and the United States. We choose providers that protect data with appropriate safeguards.",
        ],
      },
      {
        h: "11. Children",
        p: [
          "DevUp is not meant for children under 13. If you believe a child under 13 has created an account, contact us and we will delete it.",
        ],
      },
      {
        h: "12. Changes and contact",
        p: [
          "If we change this policy in a meaningful way, we will notify you in DevUp. The version and date at the top show the current text. To ask a question, request help with your data, or complain, write to devup.team.az@gmail.com. You may also contact the data protection authority in your country.",
        ],
      },
    ],
  },

  {
    id: "cookies",
    name: "Cookie Policy",
    version: "1.0",
    updated: "January 2, 2027",
    intro:
      "This policy explains how DevUp uses cookies and similar browser storage. We keep it to what the website needs to work.",
    sections: [
      {
        h: "1. What are cookies and browser storage",
        p: [
          "Cookies are small files that a website saves in your browser. Browsers also offer similar storage, such as local storage. Websites use them to remember who you are and your settings.",
        ],
      },
      {
        h: "2. What DevUp uses",
        ul: [
          "Sign-in session: keeps you signed in and lets the site know which account is yours. Without it, DevUp cannot work. Essential.",
          "Security and two-factor checks: help protect your account. Essential.",
          "Interface settings: remember small choices, such as the lesson or tab you were using. Functional.",
          "Visit statistics: a random ID that lets us count our own visitors. It is not shared with third parties.",
        ],
      },
      {
        h: "3. What DevUp does not use",
        ul: [
          "advertising cookies;",
          "cross-site tracking or profiling;",
          "third-party analytics cookies.",
        ],
      },
      {
        h: "4. Third-party services",
        p: [
          "When you sign in with Google or GitHub, those services set their own cookies on their own websites under their own policies. Some lessons include embedded videos, for example from YouTube. A video provider may set cookies when you play its video.",
        ],
      },
      {
        h: "5. Managing cookies",
        p: [
          "You can delete or block cookies in your browser settings. If you block the essential ones, you will not be able to stay signed in to DevUp.",
        ],
      },
      {
        h: "6. Changes and contact",
        p: [
          "If we start using other kinds of cookies, we will update this policy and ask for your consent where it is required. Questions: devup.team.az@gmail.com.",
        ],
      },
    ],
  },

  {
    id: "community",
    name: "Community guidelines",
    version: "1.0",
    updated: "December 2, 2026",
    intro:
      "The DevUp community exists so learners can ask questions, share projects and help each other. These rules keep it useful and friendly for everyone.",
    sections: [
      {
        h: "1. Be respectful",
        ul: [
          "Treat everyone politely, whatever their level. Every expert was once a beginner.",
          "No harassment, insults, hate speech, threats or discrimination.",
          "Disagree with ideas, not with people.",
        ],
      },
      {
        h: "2. Ask good questions",
        ul: [
          "Use a clear title and explain what you tried and what happened.",
          "Include the relevant code as text, not only as a screenshot.",
          "Search first. Your question may already be answered.",
        ],
      },
      {
        h: "3. Give helpful answers",
        ul: [
          "Explain why, not only what. Help the person learn.",
          "Be honest when you are not sure.",
          "Mark an answer as accepted when it solves your problem.",
        ],
      },
      {
        h: "4. Learn honestly",
        ul: [
          "Do not share answers to quizzes, final exams or graded projects.",
          "Do not present someone else's work as your own.",
          "Do not use tricks or bots to gain XP, streaks or leaderboard places.",
        ],
      },
      {
        h: "5. Keep it safe and legal",
        ul: [
          "Do not post personal data of other people, or your own passwords, keys or tokens.",
          "Do not share malware, or instructions meant to harm systems or people.",
          "Only post content that you have the right to share.",
        ],
      },
      {
        h: "6. No spam",
        ul: [
          "No advertising, unrelated links, repeated posts or mass self-promotion.",
          "Share your own projects where it is relevant and welcome.",
        ],
      },
      {
        h: "7. Reporting and enforcement",
        p: [
          "If you see content that breaks these rules, report it to devup.team.az@gmail.com with a link. We may remove content, warn you, or suspend or close accounts that break the rules, depending on how serious or repeated the problem is. Serious violations can lead to immediate removal, and certificates obtained by cheating can be revoked.",
        ],
      },
    ],
  },
];
// Shown in Articles (a first-time window and a "Rules" button). Kept out of LEGAL_DOCS on purpose,
// so it does not appear in the landing footer. Plain English (A2-B1).
export const ARTICLE_RULES = {
  id: "article-rules",
  name: "Article rules",
  version: "1.0",
  updated: "December 15, 2026",
  intro:
    "Articles are a place to tell the story of a project you finished on DevUp. Please read these simple rules before you write. They help keep Articles useful and safe for everyone.",
  sections: [
    {
      h: "1. What to write about",
      ul: [
        "A project you built: what it does, how you built it, and what you learned.",
        "A problem you solved and how you solved it.",
        "A small guide that helps other learners.",
        "Write in your own words. Your own story is the most useful thing for readers.",
      ],
    },
    {
      h: "2. What is not allowed",
      ul: [
        "Text copied from another website, book or person. If you use an idea or a short quote, say where it came from.",
        "Advertising, spam, or links that have nothing to do with your project.",
        "Insults, hate, threats or content that hurts other people.",
        "Adult, violent or illegal content.",
        "Text that only says nothing new, for example a long text made by AI without your own project details.",
      ],
    },
    {
      h: "3. Keep private things private",
      ul: [
        "Never put passwords, API keys, tokens or secret links in your text or code.",
        "Do not share phone numbers, home addresses or private messages (yours or other people's).",
        "Check your screenshots and code before you send the article.",
      ],
    },
    {
      h: "4. Links",
      ul: [
        "You can add a live link (your deployed site) and a GitHub link.",
        "The links must open and must be safe. Links that do not work, or that look dangerous, will be refused.",
        "You can only attach a project that you really finished on DevUp.",
      ],
    },
    {
      h: "5. How the review works",
      ul: [
        "When you press Send for review, the DevUp team reads your article. Until then, only you can see it.",
        "If it is approved, it appears in Articles and you get a notification.",
        "A published article is public. Anyone on the internet, including search engines such as Google, can read it, even without a DevUp account. Your name is shown unless you hide yourself from the leaderboard; then it shows as \"Anonymous learner\".",
        "If it needs changes, you will see the reason. Fix it and send it again.",
        "After 1 approved article, your next articles are published at once. We can still remove an article later if it breaks these rules.",
      ],
    },
    {
      h: "6. Articles on other websites",
      ul: [
        "You can write your article on another site and share the link here, with a short summary.",
        "The link must open for everyone, without a login or a payment.",
        "Links from well-known sites (dev.to, Hashnode, Medium, LinkedIn, GitHub, Substack, freeCodeCamp, HackerNoon, Notion) are published at once after 1 approved article.",
        "Links from other sites are always read by the team first.",
        "Do not share the same link twice. If the page changes into something that breaks these rules, we remove the article.",
      ],
    },
    {
      h: "7. Limits",
      ul: [
        "You can send 2 articles for review each day.",
        "An article needs at least 400 characters. A short title and a few lines are not enough to share a story.",
        "A title can have up to 120 characters. A comment can have up to 500 characters.",
        "A cover image must be PNG, JPG or WebP and small enough to load fast.",
      ],
    },
    {
      h: "8. Reports and removal",
      ul: [
        "Any reader can report an article that breaks the rules.",
        "If 3 different readers report an article, it is hidden until the DevUp team checks it.",
        "We can remove an article or a comment that breaks these rules. Serious or repeated problems can lead to a limit on your account.",
      ],
    },
    {
      h: "9. Comments",
      ul: [
        "Be kind and helpful. Say what you liked or ask a clear question.",
        "You can delete your own comments. The author of an article can delete comments under it.",
        "Please do not post spam or the same comment many times.",
      ],
    },
    {
      h: "10. Coins",
      ul: [
        "When your article is published for the first time, you can get 30 coins.",
        "You can get coins for up to 2 articles in 7 days.",
        "Coins are only for real, useful articles. We can take back rewards from spam or copied work.",
      ],
    },
    {
      h: "11. Your article, your control",
      ul: [
        "The article belongs to you. By publishing it, you allow DevUp to show it to other learners and to make a public link that people can share.",
        "You can edit or delete your article at any time.",
        "If you edit a published article, it goes back to review before readers see the new version.",
        "If you hide your profile from the leaderboard, your articles show \"Anonymous learner\" as the author.",
      ],
    },
    {
      h: "12. Questions",
      p: [
        "If something is not clear, or you think we made a mistake, write to devup.support.az@gmail.com.",
      ],
    },
  ],
};

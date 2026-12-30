// k = extra keywords that help the assistant find the right answer
export const FAQ = [
  {
    q: "What is DevUp?",
    a: "DevUp teaches IT fields from zero: Web, Backend, Mobile, Cybersecurity, Data, AI and DevOps & Cloud. Each field has a roadmap of units and lessons, and ends with a certification project and a final exam.",
    k: "about platform website information info tell explain describe overview",
  },
  {
    q: "How does the site work?",
    a: "Take the guided tour: it walks you through every part of the site. Press Start guided tour below, or use How it works on your Dashboard.",
    k: "guidedtour tour guide walkthrough tutorial instruction instructions manual around navigate",
    tour: true,
  },
  {
    q: "Is DevUp free?",
    a: "Right now, creating an account and learning on DevUp is free.",
    k: "free price pay payment money cost much premium subscription",
  },
  {
    q: "Which fields are there?",
    a: "Web, Backend, Mobile, Cybersecurity, Data, AI and DevOps & Cloud.",
    k: "list courses directions available offer",
  },
  {
    q: "Can I use DevUp in another language?",
    a: "DevUp is in English. You can use your browser's translate option; code and technology names stay in English.",
    k: "language translate translation azerbaijani turkish russian english",
  },
  {
    q: "How do I sign up?",
    a: "Create an account with your email or with Google or GitHub, then finish the second step: choose your field, mark the topics you already know and set your daily study time. The site opens after both steps.",
    k: "register registration signup create account new onboarding step",
  },
  {
    q: "I did not receive the confirmation email. What should I do?",
    a: "Check your spam folder first. If nothing arrives, you may already have an account with that email: log in with Google or GitHub, or use Forgot password.",
    k: "confirmation confirm verification email mail not arrive receive came link spam inbox message",
  },
  {
    q: "Can I sign in with Google or GitHub?",
    a: "Yes, after you have signed up. You can sign up with Google or GitHub on the sign-up page. If you press Google or GitHub on the login page without an account, you are sent to sign up first.",
    k: "google github login sign up signup account",
  },
  {
    q: "I forgot my password. How do I get back in?",
    a: "On the login page choose Forgot password, enter your email and follow the link we send you to set a new password.",
    k: "forgot password reset login sign in",
  },
  {
    q: "How do I turn on two-factor authentication?",
    a: "Open Settings, go to Account and turn on Two-factor authentication. Install an authenticator app, scan the QR code and type the code. You will be asked for a code when you sign in.",
    k: "two factor 2fa authentication authenticator security code qr protect",
  },
  {
    q: "Does logging out sign me out everywhere?",
    a: "No. Log out signs you out only on the device you are using. Your other devices stay signed in.",
    k: "logout log out sign out device phone computer session",
  },
  {
    q: "What is a roadmap and how do I add one?",
    a: "A roadmap is a step-by-step path through one field, such as Web or Backend. Open Lessons, pick a roadmap and choose Add roadmap. It then appears on your Dashboard.",
    k: "field start begin web backend mobile cybersecurity data devops second another new add",
  },
  {
    q: "How do I remove a roadmap?",
    a: "Open your Dashboard, choose the remove button on the roadmap card and confirm. Your lesson progress is kept.",
    k: "remove delete roadmap field drop leave stop",
  },
  {
    q: "Which Mobile track should I choose?",
    a: "When you add the Mobile roadmap you choose between React Native (Expo) and Flutter (Dart). Only the track you choose is shown in Lessons. React Native suits you if you already know JavaScript; Flutter uses the Dart language.",
    k: "react native flutter dart expo",
  },
  {
    q: "Can I skip topics I already know?",
    a: "Yes. Mark them when you sign up, or later in Settings > Topics. Marked units are optional: they are left out of your progress percentage and never block the next unit. You can still open and study them.",
    k: "skip know known already topics optional mark unit",
  },
  {
    q: "How long does it take to finish a roadmap?",
    a: "It depends on your pace. Set a target date on your Dashboard to see how many lessons a week you need.",
    k: "long time duration months weeks hours take finish course roadmap",
  },
  {
    q: "How does a lesson work?",
    a: "Every lesson has three parts: theory (text and a video), a quiz and a lab. A lesson counts as completed only when all three parts are done.",
    k: "theory video lab quiz parts",
  },
  {
    q: "How can the AI assistant in a lesson help me?",
    a: "On the theory page you can ask the AI assistant about parts you did not understand, or ask it to make a short summary of the lesson.",
    k: "ai gemini summary explain",
  },
  {
    q: "How do I take notes on a lesson?",
    a: "On a lesson's theory page press Take a note. All your notes are collected under Notes in the sidebar.",
    k: "note notes write lesson",
  },
  {
    q: "What is a lab and how is it checked?",
    a: "A lab is hands-on practice. You pick answers, write code or type terminal commands step by step. Each step is checked automatically and shows a message if something is missing.",
    k: "lab code check step terminal",
  },
  {
    q: "Can I see the solution?",
    a: "In labs, press Show solution to put the answer in the editor, read it and check it. In projects, the solution can be opened only after you finish, and it is read-only.",
    k: "solution answer show stuck hint lab project",
  },
  {
    q: "Where does the mobile phone preview come from?",
    a: "Mobile labs and projects show your own code in a phone frame. Write your code and press Run to see it. Before you run it, the preview stays empty.",
    k: "phone preview run",
  },
  {
    q: "What is a Unit Project?",
    a: "Each unit ends with a small project built in milestones. You write the code in the editor, each milestone is checked, and you can see the result in the preview.",
    k: "unit project milestone",
  },
  {
    q: "How do I pass a Unit Quiz?",
    a: "A Unit Quiz has 25 questions split into parts. You need at least 70% (18 of 25) to unlock the next unit. If you fail, you can try again.",
    k: "unit quiz pass score 70 retry",
  },
  {
    q: "Why is the next unit locked?",
    a: "Lessons inside a unit are open, but the next unit stays locked until you finish the current one, including its Unit Quiz and Unit Project. Units you marked as already known are optional: they are always open and never block the next one.",
    k: "lock locked unlock",
  },
  {
    q: "What happens when I finish a unit?",
    a: "The next unit unlocks and you can continue with its lessons. Your progress percentage goes up on your Dashboard.",
    k: "finish complete done unit next after happens",
  },
  {
    q: "What is the Certification Project?",
    a: "Near the end of every roadmap you build a larger project in a workspace with an editor and step-by-step parts. Each task has a hint and an example, and your progress is saved to your account.",
    k: "capstone certification final project",
  },
  {
    q: "How does the Final Exam work?",
    a: "The Final Exam has 50 questions with a 90-minute time limit. Some questions have more than one correct answer. It opens after you pass every Unit Quiz and finish the Certification Project. Copying is turned off, and leaving the tab more than 10 times cancels the attempt.",
    k: "final exam test time limit rules",
  },
  {
    q: "Why can't I start the Final Exam?",
    a: "The exam opens only after you pass every Unit Quiz of the roadmap and finish the Certification Project. The exam page lists what is still missing.",
    k: "cannot start open exam button disabled locked missing requirement",
  },
  {
    q: "How many times can I take the Final Exam?",
    a: "You have 5 attempts in 24 hours. If you use them all, wait and try again later.",
    k: "exam attempts tries retry again fail failed limit",
  },
  {
    q: "Can I copy or switch tabs during the Final Exam?",
    a: "No. Copy, cut and right-click are turned off. You may leave the tab or window 10 times; on the next one the attempt is cancelled and you have to try again.",
    k: "cheat cheating copy paste tab window switch leave cancelled canceled exam ai",
  },
  {
    q: "How do I earn a certificate?",
    a: "Pass all Unit Quizzes of the roadmap, finish its Certification Project and then pass the Final Exam. Your certificate appears under Certificates, where you can view it and download it as a PDF.",
    k: "certificate pdf download",
  },
  {
    q: "The name on my certificate is wrong. What should I do?",
    a: "The name is taken from your account when the certificate is issued and can't be edited by users. Write to devup.support.az@gmail.com and we will fix it.",
    k: "certificate name wrong change",
  },
  {
    q: "Where can I see my progress?",
    a: "Your Dashboard shows lessons completed, learning time, your day streak and the percentage of each roadmap. Lessons shows progress inside every unit.",
    k: "progress percent percentage stats statistics completed far track see",
  },
  {
    q: "Is my progress saved on every device?",
    a: "Yes. Your progress is stored in your account, so you can continue on any device after you sign in.",
    k: "progress save sync device phone study computer",
  },
  {
    q: "How do I set a study goal?",
    a: "Use the Set a target date card on your Dashboard: pick a roadmap and a date, and it shows how many lessons a week you need. You can set a goal for every roadmap you have added and swipe between them.",
    k: "goal daily target date plan schedule pace deadline",
  },
  {
    q: "What are XP, streaks and the leaderboard?",
    a: "You earn XP by completing lessons, quizzes and labs. Your streak grows each day you study. You can choose up to 3 rest days a week in Settings > Notifications, and missing those days does not break it. The leaderboard under Achievements shows you with the learners just ahead of and behind you.",
    k: "xp streak leaderboard rank achievements flame points",
  },
  {
    q: "Can I hide my name on the leaderboard?",
    a: "Yes. Open Settings and turn on the leaderboard privacy option. Other learners will see you as Anonymous learner.",
    k: "anonymous hide privacy leaderboard",
  },
  {
    q: "What are Daily challenges?",
    a: "Three small coding tasks every day. Solving them earns XP and coins, and finishing all three gives a bonus.",
    k: "daily challenge challenges task tasks skip",
  },
  {
    q: "How do I earn coins?",
    a: "Solve Daily challenges (up to 40 coins a day with the bonus for all three) and finish Simulator tasks on time. A missed Simulator deadline costs coins. Another learner can also send you coins.",
    k: "come coin coins earn earning get collect gain make receive points balance money",
  },
  {
    q: "What can I buy with coins?",
    a: "Open Shop in the sidebar. You can buy streak badges, name colours, code editor themes, DevBot accessories, hoodies and skins, message bubbles, chat backgrounds, profile banners and avatar frames, or restore your streak. Coins never buy lessons, exams or certificates.",
    k: "shop store market coin coins buy purchase spend items item use",
  },
  {
    q: "What are the prices of the items?",
    a: "Themes 500, DevBot accessories and hoodies 400 to 800, skins 1500 to 1800, bubbles 500 to 1000, chat backgrounds 400 to 600, banners 700 to 900, frames 1000, name colours 600 to 2000 and streak badges 500, 1500 and 4000 coins.",
    k: "price prices cost costs expensive cheap coin coins much item items crown",
  },
  {
    q: "Can I buy coins with real money?",
    a: "No. Coins are only earned on DevUp or received from another learner. They can't be bought or turned into money.",
    k: "real money buy purchase coins pay card dollars manat sell cash",
  },
  {
    q: "I lost my streak. Can I restore it?",
    a: "Yes, in the Shop, within 3 days of the missed day. Each missed day counts as one restore. You get 3 free restores every month. After that you can buy up to 3 a week for 150, 300, 600 coins. Your Dashboard shows a notice when a restore is possible.",
    k: "streak restore recover repair lost lose broke broken miss missed gap back return reset fire flame",
  },
  {
    q: "What are the flame badges next to names?",
    a: "They are streak badges. Reach a best streak of 30, 90 or 180 days, then buy the bronze, silver or gold badge in the Shop. It shows next to your name on your profile, the leaderboard and in Community.",
    k: "badge badges flame fire shield icon next name streak bronze silver gold 30 90 180",
  },
  {
    q: "How do I get a new code editor colour theme?",
    a: "Buy a theme in the Shop (Neon, Matrix, Retro, Ocean, Sakura or Midnight). It applies to the code editors in lessons, projects and the Simulator. Press Take off to return to the normal look.",
    k: "code editor theme themes colour color neon matrix retro ocean sakura midnight syntax ide",
  },
  {
    q: "How can I dress up DevBot?",
    a: "In the Shop you can buy hats, glasses and headphones, hoodie colours, or a whole skin: Astronaut, Ninja or Wizard. A skin replaces the hoodie and hat while you wear it.",
    k: "devbot robot bot dress clothes outfit wear accessory accessories hat cap crown glasses headphones hoodie skin skins costume astronaut ninja wizard customize",
  },
  {
    q: "How do I decorate my profile?",
    a: "Buy a profile banner, an animated avatar frame or a name colour in the Shop. Other learners see them on your profile; your frame and name colour also show in your sidebar card.",
    k: "decorate customize customise style profile banner cover frame border circle avatar name colour color nickname look pretty",
  },
  {
    q: "How do I change my message colour or chat background?",
    a: "Buy a message bubble or a chat background in the Shop. Both sides see your bubble colour; the background is only on your own screen.",
    k: "message messages chat bubble bubbles background wallpaper colour color conversation dm",
  },
  {
    q: "How do I send a gift or coins to someone?",
    a: "Open the learner's profile (search by name or @username on your Profile page) and press Send a gift. You can buy them an item, or send 10 to 500 coins a day. Streak badges can't be gifted.",
    k: "gift gifts present send give transfer share coins item friend someone another user learner person",
  },
  {
    q: "How do I move my question to the top?",
    a: "Open your own question in Community and press Boost for 24h. It stays at the top for 24 hours and costs 250 coins.",
    k: "boost question top promote pin highlight community first up",
  },
  {
    q: "How is my learning time counted?",
    a: "Time is counted while you are on a lesson, project, certification project or exam page. It stops after 30 minutes without any activity.",
    k: "learning study time timer hours minutes counted count tracking spent zero not changing",
  },
  {
    q: "What is My Mistakes?",
    a: "Questions you answer wrong in a quiz are saved under My Mistakes in the sidebar. You can try them again there; a question leaves the list once you get it right.",
    k: "mistake mistakes wrong answers review errors",
  },
  {
    q: "What is the Simulator?",
    a: "The Simulator is a company workspace where you practise real job tasks: they arrive by mail with a deadline and you solve them on a virtual computer. Open it from the sidebar.",
    k: "simulator company job work computer manager tasks",
  },
  {
    q: "What can I find in Projects?",
    a: "Projects shows the projects you built, project ideas to practise on, and websites where you can find more projects.",
    k: "projects ideas",
  },
  {
    q: "Can I upload my finished project to GitHub?",
    a: "Yes. Open a completed project from My projects. You can download it or use Add to GitHub to push it to your own GitHub account.",
    k: "github upload push download repository",
  },
  {
    q: "What is in Resources?",
    a: "Resources collects free books, websites, videos, tools, cheat sheets and practice sites. Use the tabs and search to find what you need, and save items you like.",
    k: "resources books videos tools cheat sheets",
  },
  {
    q: "How do I suggest a resource?",
    a: "Open Resources and choose Suggest a resource. Pick a type, add the link and a short description, then send it. The team reviews every suggestion.",
    k: "suggest resource add link",
  },
  {
    q: "Where can I find the things I bookmarked?",
    a: "Everything you bookmark appears under Saved in the sidebar. Use the tabs there to filter by type.",
    k: "bookmark saved save items",
  },
  {
    q: "How do I ask a question in the community?",
    a: "Open Community, choose Ask a question, pick a field, write a title and details, then post. You can mark the best answer as solved.",
    k: "community forum post answer",
  },
  {
    q: "How do I change my username or profile details?",
    a: "Open Settings and go to Profile. There you can change your username (3 to 20 characters: letters, numbers and _), full name, bio, country, links and photo, then save.",
    k: "username user name nickname profile edit rename bio photo avatar picture country link github linkedin portfolio",
  },
  {
    q: "How do I add a profile photo?",
    a: "Open Settings, go to Profile and choose Upload photo. To take it away, use Remove next to it.",
    k: "photo picture avatar upload profile",
  },
  {
    q: "How do I change my email?",
    a: "Open Settings, go to Account and choose to change your email. We send a confirmation link to the new address; your current email stays active until you confirm.",
    k: "email mail address change",
  },
  {
    q: "How do I change my password?",
    a: "Open Settings, go to Account and choose Change password. If you signed in with Google or GitHub, manage your password with that provider.",
    k: "password change",
  },
  {
    q: "How do I switch between light and dark theme?",
    a: "Open Settings, go to Appearance and pick Light, Dark or System. Your choice is remembered.",
    k: "dark mode theme light white appearance color colour look change",
  },
  {
    q: "How do I hide, rename or move the robot?",
    a: "Open Settings, go to Appearance to turn DevBot off or give it a name. To move it, drag it anywhere on the screen.",
    k: "robot devbot bot hide off disable rename name move drag remove",
  },
  {
    q: "How do I reset my progress?",
    a: "Open Settings, go to Account and find the Danger zone. Reset progress clears your lesson progress but keeps your account.",
    k: "reset progress start over",
  },
  {
    q: "How do I delete my account or my data?",
    a: "Open Settings and use Delete account in the Danger zone. For other data deletion requests, write to devup.support.az@gmail.com.",
    k: "delete account data remove",
  },
  {
    q: "How do I contact the DevUp team?",
    a: "Open the Contact us tab. Send ideas and suggestions to devup.team.az@gmail.com, and problems or bugs to devup.support.az@gmail.com.",
    k: "contact email support team bug problem slow broken error crash loading",
  },
];

/* ---------- assistant: FAQ matching ---------- */
const STOP = new Set(
  "a an the i me my we to do does did how can could would should is are was am be it its of in on for at by from with about what where when why which who and or you your there this that these will has have get got want need please some any not dont cant if so just work works site app".split(" "),
);
// different words for the same thing
const SYNONYM = {
  picture: "photo", pic: "photo", image: "photo", avatar: "photo", foto: "photo",
  remove: "delete", erase: "delete",
  edit: "change", update: "change", modify: "change", rename: "change",
  cert: "certificate", diploma: "certificate",
  pwd: "password", passwd: "password", mail: "email",
  lecture: "lesson", course: "roadmap", log: "login", signin: "login",
  night: "dark", tema: "theme", thema: "theme", appearance: "theme", colour: "color",
};

const stem = (w) => w.replace(/(ing|ed|es|s|e)$/, "");

function rawWords(text) {
  return text
    .toLowerCase()
    .replace(/\be-?mail\b/g, "email")
    .replace(/\b(sign|log) in\b/g, "login")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP.has(w));
}

// every word the FAQ knows: used to repair typos ("prifle" -> "profile")
const VOCAB = [...new Set(FAQ.flatMap((f) => rawWords(f.q + " " + f.k + " " + f.a)))];

// edit distance, a swap of two neighbours counts as one
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

function repair(word) {
  if (SYNONYM[word] || word.length < 5 || VOCAB.includes(word) || VOCAB.some((v) => stem(v) === stem(word))) return word;
  let best = word;
  let score = 3;
  for (const v of VOCAB) {
    if (Math.abs(v.length - word.length) > 2 || v[0] !== word[0]) continue;
    const d = distance(word, v);
    const allowed = Math.max(v.length, word.length) >= 6 ? 2 : 1;
    if (d <= allowed && d < score) {
      best = v;
      score = d;
    }
  }
  return best;
}

const stems = (text) => [...new Set(rawWords(text).map((w) => stem(SYNONYM[w] || w)))];

const FAQ_INDEX = FAQ.map((f) => ({
  item: f,
  title: stems(f.q),
  strong: stems(f.q + " " + f.k),
  weak: stems(f.a),
}));

// common verbs say little about the subject
const GENERIC = new Set(
  "add chang mak find us see open new choos put set start turn page button lesson devup account show giv tak many".split(" ").map(stem),
);

function weight(w) {
  // once a question is read as "show me how the site works", that wins
  if (w === "guidedtour") return 6;
  if (GENERIC.has(w)) return 0.5;
  const n = FAQ_INDEX.filter((e) => e.strong.includes(w)).length;
  return n ? Math.log(1 + FAQ_INDEX.length / n) : 1;
}

function findAnswers(text) {
  text = text.replace(/\b(this|the|your) (web ?)?(site|website|platform|app)\b|\blearn here\b/gi, "devup");
  // "how is this site working", "how to use devup", "working principle" mean the guided tour
  text = text.replace(
    /\bhow\b[\w\s]{0,25}?\b(devup|it|this|everything)\b[\w\s]{0,12}?\b(work\w*|wok\w*|function\w*|used?)\b|\bhow\b[\w\s]{0,25}?\b(work\w*|wok\w*|function\w*|use|using)\b[\s]{1,3}(of )?(devup|it|this)\b|\bwor?k(ing)? principles?( of devup)?\b|\bprinciples? of (work|devup)\w*|\bshow me around\b|\bexplain (me )?how devup\w*/gi,
    "guidedtour",
  );
  // phrasings whose common words would point at the wrong answer
  text = text
    .toLowerCase()
    .replace(/\bhow much (does|is) (it|devup|this)( cost)?\b/, "devup free")
    .replace(/\b(do|spend)( \w+)? with (my |the )?coins\b/, "shop buy")
    .replace(/\bbuy (more |some )?coins\b(?! in)/, "buy coins real money")
    .replace(/\brename\b(?=.*\b(dev ?bot|robot|bot)\b)/, "name hide");
  const words = [...new Set(rawWords(text).map(repair).map((w) => stem(SYNONYM[w] || w)))];
  if (words.length === 0) return [];
  // "what is devup" has only common words: let them count then
  const onlyGeneric = words.every((w) => GENERIC.has(w));
  return FAQ_INDEX.map((entry) => {
    let score = 0;
    let topic = false;
    words.forEach((w) => {
      const value = weight(w);
      if (entry.strong.includes(w)) {
        score += value + (entry.title.includes(w) ? 0.3 * value : 0);
        if (onlyGeneric || !GENERIC.has(w)) topic = true;
      } else if (entry.weak.includes(w)) score += 0.25 * value;
    });
    // between equals, prefer the question with fewer unrelated words
    if (topic) score -= 0.01 * entry.title.length;
    return { item: entry.item, score: topic ? score : 0 };
  })
    .filter((r) => r.score > 0)
    .sort((x, y) => y.score - x.score);
}

/* ---------- small talk ---------- */
// lower case, no punctuation, Azerbaijani/Turkish letters as plain ones
function plain(text) {
  const map = { "ə": "e", "ı": "i", "ş": "s", "ç": "c", "ğ": "g", "ö": "o", "ü": "u" };
  return text
    .toLowerCase()
    .replace(/\u0307/g, "")
    .replace(/[əışçğöü]/g, (c) => map[c])
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// checked in this order, so "hi, how are you" gets the "how are you" answer
const TALK = [
  [/\b(who (are|r) (you|u)|what are you|whats your name|what is your name|your name|sen kimsen|kimsen|adin (ne|nedir))\b/, "who"],
  [/\b(how (are|r) (you|u)|how do you do|hows it going|how is it going|whats up|sup|necesen|necesiniz|nasilsin|ne var ne yox)\b/, "how"],
  [/\b(what can you do|can you help( me)?$|help me$|ne ede bilirsen)\b/, "can"],
  [/\b(thank you|thank u|thanks|thank|thx|sag ol|sagol|tesekkur|tesekkurler|cox sag ol)\b/, "thanks"],
  [/\b(goodbye|good bye|goodbay|good bay|bye|see you|see ya|cya|good night|helelik|gorusenedek|xudahafiz|gule gule)\b/, "bye"],
  [/\b(youre (great|cool|awesome|the best)|you are (great|cool|awesome|the best)|good job|well done|love you|superson|afersen)\b/, "praise"],
  [/^(hi|hii|hello|hey|yo|salam|selam|merhaba|good (morning|afternoon|evening))\b/, "hi"],
];

const REPLIES = {
  how: "I'm great, thanks for asking! Ready to learn with you. How are you?",
  can: "I can explain how lessons, quizzes, projects, certificates and your account work. Just ask.",
  thanks: "You're welcome! Anything else I can help with?",
  bye: "Goodbye! See you at the next lesson.",
  praise: "Thank you! You're doing great too. Keep going!",
  hi: "Hi! Ask me anything about lessons, quizzes, certificates or your account.",
  good: "Glad to hear that! Shall we learn something today?",
  bad: "Sorry to hear that. A short break can help. I'm here when you're ready.",
};

function smallTalk(text, name) {
  const p = plain(text);
  // long messages are real questions, not small talk
  if (!p || p.split(" ").length > 6) return null;
  let kind = TALK.find(([re]) => re.test(p))?.[1];
  if (!kind && /^(im |i am )?(fine|good|great|ok|okay|yaxsiyam|yaxsi)( thanks| too)?$/.test(p)) kind = "good";
  if (!kind && /^(im |i am )?(bad|sad|tired|not good|pisem|yorgunam)$/.test(p)) kind = "bad";
  if (!kind) return null;
  if (kind === "who")
    return { text: "I'm {name}, your robot buddy on DevUp. I answer questions and cheer you on while you learn.", vars: { name: name || "DevBot" } };
  return { text: REPLIES[kind] };
}

export function botReply(text, name) {
  const talk = smallTalk(text, name);
  if (talk) return talk;
  const found = findAnswers(text);
  if (found.length === 0) {
    // a question about the site we don't know: explain DevUp and offer the tour
    if (/\bdevup\b|\b(this|the) (web ?)?(site|website|platform|app)\b/i.test(text))
      return { text: FAQ[0].a, tour: true };
    return {
      text: "Sorry, I couldn't find an answer to that. Try other words, take the guided tour, or contact our support team.",
      tour: true,
      contact: true,
    };
  }
  return {
    text: found[0].item.a,
    tour: found[0].item.tour,
    related: found.slice(1, 3).map((r) => r.item.q),
  };
}


// @ts-nocheck
// Freelance client jobs. Pure and deterministic: the same field + seed + template always gives the same job.
// Runs in the browser (to show the job and run the checks) and, as a copy, in the "jobs" edge function.
// Kinds: html (page graded in a sandbox), js (functions graded by tests), sql (query graded against a reference), config (text graded by patterns).

export const WEEKLY_LIMIT = 3;
export const OFFER_SLOTS = 5;
export const PASS_RATE = 0.4;

const rng = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const int = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
const pick = (r, a) => a[Math.floor(r() * a.length)];
const some = (r, a, n) => {
  const c = [...a];
  const out = [];
  while (out.length < n && c.length) out.push(c.splice(Math.floor(r() * c.length), 1)[0]);
  return out;
};
const r2 = (n) => Math.round(n * 100) / 100;

const CLIENTS = [
  ["Daniel Foster", "owner"], ["Priya Nair", "founder"], ["Marcus Weber", "manager"], ["Elena Petrova", "co-founder"],
  ["Tom Okafor", "owner"], ["Sara Lindqvist", "marketing lead"], ["Hannah Cole", "owner"], ["Diego Alvarez", "operations manager"],
];
const WEB_BIZ = [
  ["Brew & Bean", "a small coffee shop", "coffee"], ["PeakFit Studio", "a local fitness studio", "fitness"], ["GreenLeaf Florist", "a flower shop", "flowers"],
  ["Northwind Bikes", "a bicycle repair shop", "bikes"], ["Luna Bakery", "a family bakery", "baked goods"], ["Quick Paws", "a dog-walking service", "dog walking"],
];
const DEV_BIZ = ["a small online shop", "a startup that sells tickets", "a food delivery service", "a freelance marketplace", "a travel booking site", "a language school"];

const job = (o) => ({ ...o, reward: { coins: o.coins, rep: o.rep } });
const who = (r) => {
  const [name, role] = pick(r, CLIENTS);
  return { name, role };
};

// ---------------------------------------------------------------- Web (html)
const PAGE_CSS = "/* write your styles here */";
function webLanding(r) {
  const [biz, what, thing] = pick(r, WEB_BIZ);
  const links = some(r, ["Home", "Menu", "About", "Pricing", "Gallery", "Contact", "Blog"], int(r, 3, 4));
  const plans = int(r, 3, 3);
  const prices = Array.from({ length: plans }, () => int(r, 5, 90));
  const c = who(r);
  const reqs = [
    ["nav", `A <header> with a <nav> that has exactly ${links.length} links: ${links.join(", ")}.`, `return !!$("header nav") && $$("header nav a").length===${links.length} && ${JSON.stringify(links)}.every(t=>$$("header nav a").some(a=>a.textContent.trim().toLowerCase()===t.toLowerCase()))`],
    ["hero", `A main heading (<h1>) that mentions "${biz}", and a button or link with the text "Book now" under it.`, `const h=$("h1"); return !!h && /${biz.replace(/[&]/g, ".")}/i.test(h.textContent) && $$("button,a").some(e=>/book now/i.test(e.textContent))`],
    ["plans", `A pricing section with ${plans} cards (class "card"), each showing a price like $${prices[0]} and its own button.`, `const cs=$$(".card"); return cs.length===${plans} && cs.every(c=>/\\$\\s?\\d+/.test(c.textContent) && c.querySelector("button,a"))`],
    ["form", "A contact form with an email field (type email) and a submit button.", `return !!$("form input[type=email]") && !!$("form button, form input[type=submit]")`],
    ["thanks", `After the form is submitted with an email, the page shows the text "Thank you" and no page reload happens (your script handles the submit).`, `const f=$("form"); const i=$("form input[type=email]"); if(!f||!i) return false; i.value="client@example.com"; f.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true})); const b=$("form button, form input[type=submit]"); if(b) b.click(); await sleep(150); return /thank you/i.test(document.body.textContent)`],
    ["noscroll", "On a phone screen (375 px wide) the page does not scroll sideways.", "return document.documentElement.scrollWidth<=window.innerWidth+1", 375],
    ["stack", "On a phone screen the cards are placed one under the other, not side by side.", `const cs=$$(".card"); if(cs.length<2) return false; const a=cs[0].getBoundingClientRect(), b=cs[1].getBoundingClientRect(); return b.top>=a.bottom-2`, 375],
  ];
  return job({
    kind: "html", file: "index.html", title: `Landing page for ${biz}`, params: { links, biz, prices }, coins: 70, rep: 16, client: { ...c, biz },
    brief: [
      `Hi! I'm ${c.name}, ${c.role} of ${biz}, ${what}. Until now people have found us only through friends and word of mouth. We have no website at all, and more and more customers ask me "do you have a page where I can see everything and book?". I would like to finally say yes.`,
      `## What I imagine`,
      `Just one clean page, not a big shop. When a stranger opens it on their phone, in ten seconds they should understand who we are, what we offer and how to book. I do not care about fancy effects. I care that it looks tidy, the text is easy to read and nothing jumps around. Choose any colours that feel friendly.`,
      `## What should be on the page`,
      `- A menu at the very top with these ${links.length} entries: ${links.join(", ")}. This is how people move around.\n- Right under it a big welcome area with the name of our business in large letters and a "Book now" button.\n- Our three plans for ${thing}, shown as three equal boxes side by side. Each box has its price (${"$" + prices.join(", $")}) and its own button.\n- At the bottom a small contact form where a visitor leaves an email address. After they send it, the page should politely say "Thank you" and stay where it is, not jump back to the top or reload.`,
      `## Please think about phones`,
      `Most of our customers will open this on a phone. On a small screen nothing may stick out of the side so that people have to swipe left and right, and the three plan boxes should stand one under the other instead of being squeezed side by side.`,
      `## How I will judge it`,
      `I will open the page on my computer, then on a phone-sized window, and tick off the checklist below point by point. Please follow the wording of the list, because my assistant does exactly that. Everything must be in one single file, with no extra downloads.`,
    ],
    reqs: reqs.map(([id, text]) => ({ id, text })),
    checks: reqs.map(([id, , code, w]) => ({ id, code, w: w || 1100 })),
    starter: `<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${biz}</title>\n<style>\n${PAGE_CSS}\n</style>\n</head>\n<body>\n<!-- build the page here -->\n<script>\n// optional JavaScript\n</script>\n</body>\n</html>\n`,
  });
}

function webFilter(r) {
  const cat = some(r, ["Shoes", "Bags", "Hats", "Jackets", "Watches"], 3);
  const items = [];
  cat.forEach((c) => { for (let i = 0; i < int(r, 2, 3); i++) items.push([`${c.slice(0, -1)} ${String.fromCharCode(65 + items.length)}`, c, int(r, 20, 150)]); });
  const total = items.length;
  const byCat = (c) => items.filter((x) => x[1] === c).length;
  const c = who(r);
  const list = items.map(([n, cc, p]) => `${n} (${cc}, $${p})`).join("; ");
  const reqs = [
    ["all", `All ${total} products are shown as separate cards (class "product") with name and price.`, `const ps=$$(".product"); return ps.length===${total} && ps.every(p=>/\\$\\s?\\d+/.test(p.textContent))`],
    ["btns", `One filter button per category (${cat.join(", ")}) plus a button "All".`, `const b=$$("button"); return ${JSON.stringify(["All", ...cat])}.every(t=>b.some(x=>x.textContent.trim().toLowerCase()===t.toLowerCase()))`],
    ["filter", `Clicking "${cat[0]}" hides every product that is not in that category (visible cards: ${byCat(cat[0])}).`, `const b=$$("button").find(x=>x.textContent.trim().toLowerCase()==="${cat[0].toLowerCase()}"); if(!b) return false; b.click(); await sleep(100); const vis=$$(".product").filter(p=>p.offsetParent!==null && getComputedStyle(p).display!=="none"); return vis.length===${byCat(cat[0])}`],
    ["counter", `A line with id "count" shows how many products are visible, for example "${byCat(cat[1])} products" after choosing ${cat[1]}.`, `const b=$$("button").find(x=>x.textContent.trim().toLowerCase()==="${cat[1].toLowerCase()}"); if(!b) return false; b.click(); await sleep(100); const el=$("#count"); return !!el && el.textContent.includes("${byCat(cat[1])}")`],
    ["reset", `Clicking "All" shows all ${total} products again.`, `const f=$$("button").find(x=>x.textContent.trim().toLowerCase()==="${cat[2].toLowerCase()}"); const a=$$("button").find(x=>x.textContent.trim().toLowerCase()==="all"); if(!f||!a) return false; f.click(); await sleep(60); a.click(); await sleep(100); const vis=$$(".product").filter(p=>p.offsetParent!==null && getComputedStyle(p).display!=="none"); return vis.length===${total}`],
  ];
  return job({
    kind: "html", file: "index.html", title: "Product list with category filter", params: { cat, items, total }, coins: 75, rep: 17, client: { ...c, biz: "an online clothing shop" },
    brief: [
      `Hello, ${c.name} here, ${c.role} of a small online clothing shop. We are growing nicely, but our product page has become one very long list. Customers scroll and scroll, get tired and leave without buying. Last month I watched a friend try to find a bag on our page and she gave up after a minute. That hurt.`,
      `## What I want`,
      `A single product page where a customer can narrow down the list with one click. They tap "Shoes" and only shoes stay on the screen. They tap "All" and everything comes back. It should feel instant and obvious, like a light switch.`,
      `## Our products`,
      `For now we sell these items (name, kind of product and price): ${list}.`,
      `Please type these products straight into the page. We do not have a database yet, so nothing should be loaded from somewhere else.`,
      `## How it should look and behave`,
      `- Every product is shown as its own little card with its name and its price.\n- Above the cards there is a row of buttons: one for each kind of product (${cat.join(", ")}) and one called "All".\n- When a customer taps a kind, the cards of the other kinds disappear.\n- Below the buttons a small line tells the customer how many products they are looking at right now, for example "${byCat(cat[1])} products".\n- Colours and style are up to you. I only ask for clean and readable.`,
      `## How I will judge it`,
      `I will click every button and check the cards and the counter. Please follow the checklist below exactly. It must be one single file that works without any extra downloads.`,
    ],
    reqs: reqs.map(([id, text]) => ({ id, text })),
    checks: reqs.map(([id, , code]) => ({ id, code, w: 1100 })),
    starter: `<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>Shop</title>\n<style>\n${PAGE_CSS}\n</style>\n</head>\n<body>\n<!-- buttons, counter and product cards go here -->\n<script>\n// filter logic goes here\n</script>\n</body>\n</html>\n`,
  });
}

function webForm(r) {
  const c = who(r);
  const biz = pick(r, ["a yoga studio", "a barber shop", "a language school", "a dental clinic"]);
  const okMsg = pick(r, ["Booked!", "Booking confirmed", "See you soon"]);
  const need = pick(r, ["Please fill in all fields", "All fields are required", "Missing information"]);
  const reqs = [
    ["fields", `A form with three inputs: name (type text), email (type email) and date (type date), and a submit button.`, `return !!$("form input[type=text]") && !!$("form input[type=email]") && !!$("form input[type=date]") && !!$("form button, form input[type=submit]")`],
    ["empty", `Submitting an empty form shows the message "${need}" in an element with id "message" and does not show the success text.`, `const f=$("form"); if(!f) return false; f.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true})); const b=$("form button, form input[type=submit]"); if(b) b.click(); await sleep(120); const m=$("#message"); return !!m && m.textContent.includes(${JSON.stringify(need)}) && !m.textContent.includes(${JSON.stringify(okMsg)})`],
    ["bademail", `If the email has no "@" the message says "Invalid email".`, `const f=$("form"); if(!f) return false; $("form input[type=text]").value="Ann Lee"; $("form input[type=email]").value="ann.example.com"; $("form input[type=date]").value="2027-03-01"; f.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true})); const b=$("form button, form input[type=submit]"); if(b) b.click(); await sleep(120); const m=$("#message"); return !!m && /invalid email/i.test(m.textContent)`],
    ["ok", `With valid data the message becomes "${okMsg}" followed by the person's name, for example "${okMsg} Ann Lee".`, `const f=$("form"); if(!f) return false; $("form input[type=text]").value="Ann Lee"; $("form input[type=email]").value="ann@example.com"; $("form input[type=date]").value="2027-03-01"; f.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true})); const b=$("form button, form input[type=submit]"); if(b) b.click(); await sleep(120); const m=$("#message"); return !!m && m.textContent.includes(${JSON.stringify(okMsg)}) && m.textContent.includes("Ann Lee")`],
    ["clear", `After a successful booking the three fields are cleared.`, `const f=$("form"); if(!f) return false; const t=$("form input[type=text]"), e=$("form input[type=email]"), d=$("form input[type=date]"); t.value="Ann Lee"; e.value="ann@example.com"; d.value="2027-03-01"; f.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true})); const b=$("form button, form input[type=submit]"); if(b) b.click(); await sleep(120); return t.value===""&&e.value===""&&d.value===""`],
  ];
  return job({
    kind: "html", file: "index.html", title: "Booking form with validation", params: { okMsg, need }, coins: 80, rep: 18, client: { ...c, biz },
    brief: [
      `Hi, I'm ${c.name}, ${c.role} at ${biz}. Right now everybody books by phone. I am often with a client and cannot answer, so people hang up and book somewhere else. I estimate we lose several customers every week because of this.`,
      `## What I want`,
      `A small booking form for our website. The customer types their name, their email and picks the day they want. They press the button and immediately see a friendly message on the same page. For now nothing needs to be sent anywhere, I only want the form itself to behave properly. My developer will connect it later.`,
      `## What the form must do`,
      `- It has three boxes: name, email and date, and one button to send.\n- If the customer sends it with empty boxes, they must see the message "${need}" and no confirmation.\n- If the email address is clearly wrong (it has no @ sign), they must see "Invalid email".\n- If everything is fine, they see "${okMsg}" followed by their name, for example "${okMsg} Ann Lee". After that the three boxes become empty again, ready for the next person.\n- The page must never reload or jump when they press the button.`,
      `## Please use my exact words`,
      `The messages above are written exactly the way I want customers to read them. My assistant compares them letter by letter, so please do not change them. You are free to choose the colours and the look.`,
      `## How I will judge it`,
      `I will try the form with empty boxes, with a wrong email and with correct details, and go through the checklist below. Please deliver everything in one single file.`,
    ],
    reqs: reqs.map(([id, text]) => ({ id, text })),
    checks: reqs.map(([id, , code]) => ({ id, code, w: 1100 })),
    starter: `<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>Booking</title>\n<style>\n${PAGE_CSS}\n</style>\n</head>\n<body>\n<!-- form and message go here -->\n<script>\n// validation goes here\n</script>\n</body>\n</html>\n`,
  });
}

// ---------------------------------------------------------------- JavaScript functions (Backend, Mobile, AI)
const eq = "deepEq";
const lit = (v) => JSON.stringify(v);
const near = (a, b) => `Math.abs((${a})-(${b}))<0.005`;
const STUB = (names) => names.map((n) => `function ${n}() {\n  // TODO\n}\n`).join("\n");

function backendTotal(r) {
  const T = pick(r, [5, 8, 10, 20]), S = pick(r, [4, 5, 7]), F = pick(r, [50, 75, 100]), P = pick(r, [10, 15, 20]);
  const ref = (items, coupon) => {
    const sub = r2(items.reduce((s, i) => s + i.price * i.qty, 0));
    const disc = coupon === `SAVE${P}` ? r2((sub * P) / 100) : 0;
    const after = r2(sub - disc);
    const ship = items.length === 0 || after >= F ? 0 : S;
    const tax = r2((after * T) / 100);
    return { subtotal: sub, discount: disc, shipping: ship, tax, total: r2(after + ship + tax) };
  };
  const cart1 = [{ price: 19.99, qty: 2 }, { price: 5.5, qty: 3 }];
  const cart2 = [{ price: 40, qty: 2 }, { price: 12.25, qty: 4 }];
  const cart3 = [{ price: 10, qty: 1 }];
  const t = (id, items, coupon, keys) => {
    const e = ref(items, coupon);
    return [id, `const r=calcTotal(${lit(items)}, ${lit(coupon)}); return !!r && ${keys.map((k) => near(`r.${k}`, e[k])).join(" && ")}`];
  };
  const reqs = [
    ["subtotal", "subtotal is the sum of price × qty of all items.", ...t("subtotal", cart1, "", ["subtotal"]).slice(1)],
    ["coupon", `Coupon "SAVE${P}" gives ${P}% off the subtotal (discount field). Any other coupon, or an empty one, gives no discount.`, `const a=calcTotal(${lit(cart2)}, "SAVE${P}"), b=calcTotal(${lit(cart2)}, "WRONG"); return !!a&&!!b&&${near("a.discount", ref(cart2, `SAVE${P}`).discount)}&&b.discount===0`],
    ["shipping", `Shipping is $${S}, but free ($0) when the amount after discount is $${F} or more. An empty cart has no shipping.`, `const a=calcTotal(${lit(cart3)}, ""), b=calcTotal(${lit(cart2)}, ""), c=calcTotal([], ""); return !!a&&!!b&&!!c&&a.shipping===${S}&&b.shipping===${ref(cart2, "").shipping}&&c.shipping===0`],
    ["tax", `Tax is ${T}% of the amount after discount (shipping is not taxed).`, `const r=calcTotal(${lit(cart1)}, "SAVE${P}"); return !!r&&${near("r.tax", ref(cart1, `SAVE${P}`).tax)}`],
    ["total", "total = amount after discount + shipping + tax, every money value rounded to 2 decimals.", `const r=calcTotal(${lit(cart1)}, "SAVE${P}"); const e=${lit(ref(cart1, `SAVE${P}`))}; return !!r&&${near("r.total", "e.total")}&&(String(r.total).split(".")[1]||"").length<=2`],
  ];
  const c = who(r);
  return job({
    kind: "js", file: "solution.js", title: "Order total calculator for the checkout API", params: { T, S, F, P }, coins: 75, rep: 16, client: { ...c, biz: pick(r, DEV_BIZ) },
    brief: [
      `Hello, ${c.name} (${c.role}). we run an online shop, and we have a very embarrassing problem. A customer put the same things in the basket on our website, in our mobile app and in the invoice we email, and got three different totals. One of them even complained publicly. Our old developer left and nobody dares to touch the money part.`,
      `## What I want`,
      `One single place that calculates the price of an order, so that the website, the app and the invoice always agree. You can think of it as the "cash register" of our shop.`,
      `## How our prices work`,
      `- The basket contains items. Every item has a price and a quantity, and the first step is simply adding up price times quantity for all items.\n- Customers can type a discount code. Only the code SAVE${P} is valid and it takes ${P}% off the total of the items. Any other code, or no code, gives no discount.\n- Delivery costs $${S}. But if the customer's items (after the discount) come to $${F} or more, delivery is free. An empty basket has no delivery cost either.\n- Tax is ${T}% of the amount after the discount. Delivery is not taxed.\n- The final total is the amount after the discount, plus delivery, plus tax.\n- All money amounts must be rounded to cents (2 decimals). A total like 12.3456 looks silly on an invoice.`,
      `## Notes for whoever builds it`,
      `My IT contact asked me to pass on the exact name: the function must be called calcTotal and it receives the list of items and the code. It gives back the five numbers subtotal, discount, shipping, tax and total. Please do not use any extra tools or libraries.`,
      `## How I will judge it`,
      `My assistant will feed many different baskets into it and compare with our accountant's numbers. The checklist below shows what is checked.`,
    ],
    reqs: reqs.map(([id, text]) => ({ id, text })),
    checks: reqs.map(([id, , code]) => ({ id, code })),
    starter: `// Order total calculator\nfunction calcTotal(items, coupon) {\n  // return { subtotal, discount, shipping, tax, total }\n}\n`,
  });
}

function backendLimiter(r) {
  const M = int(r, 2, 4), W = pick(r, [10, 30, 60]);
  const mk = () => {
    const win = new Map();
    return (u, now) => {
      const w = Math.floor(now / W);
      const k = `${u}:${w}`;
      const n = (win.get(k) || 0) + 1;
      win.set(k, n);
      return n <= M;
    };
  };
  const seq = (calls) => { const a = mk(); return calls.map(([u, n]) => a(u, n)); };
  const s1 = Array.from({ length: M + 2 }, () => ["ann", 5]);
  const s2 = [["ann", 3], ...Array.from({ length: M }, () => ["ann", 3]), ["ann", W + 1]];
  const s3 = [...Array.from({ length: M }, () => ["ann", 1]), ["bob", 1], ["ann", 1], ["bob", 2]];
  const run = (calls) => `const allow=createLimiter(${M}, ${W}); const got=${lit(calls)}.map(([u,n])=>allow(u,n)); return ${eq}(got, ${lit(seq(calls))})`;
  const reqs = [
    ["fn", "createLimiter(max, windowSeconds) returns a function allow(userId, nowSeconds) that returns true or false.", `const a=createLimiter(${M}, ${W}); return typeof a==="function" && typeof a("x", 1)==="boolean"`],
    ["allow", `The first ${M} requests of a user inside one window are allowed (true), the next ones are blocked (false).`, run(s1)],
    ["reset", `A new window starts every ${W} seconds (window number = floor(now / ${W})). The counter of the user starts from zero in a new window.`, run(s2)],
    ["users", "Each user has their own counter. Blocking one user must not block another.", run(s3)],
  ];
  const c = who(r);
  return job({
    kind: "js", file: "solution.js", title: "Rate limiter for the login endpoint", params: { M, W }, coins: 80, rep: 17, client: { ...c, biz: pick(r, DEV_BIZ) },
    brief: [
      `Hi, I'm ${c.name}, ${c.role}. Last week our login page was attacked: some machine tried thousands of passwords in a few minutes. Nothing was stolen, but the site was slow for everybody and I did not sleep well. I want to make sure that nobody, human or machine, can knock on our door too many times.`,
      `## What I want`,
      `A "doorman" for our login. Every person is allowed to try only a few times in a short period. If they try more, the doorman says no until the next period begins. Honest users who forget their password once or twice must never be annoyed.`,
      `## The rules of the doorman`,
      `- Time is cut into equal periods of ${W} seconds. The first period is seconds 0 to ${W - 1}, the next one starts at second ${W}, and so on.\n- In every period each person may try at most ${M} times. Try number ${M + 1} and later in the same period are refused.\n- When a new period starts, the person gets a fresh start with zero tries used.\n- Each person is counted separately. If one person is blocked, everybody else must still be able to log in.`,
      `## Notes for whoever builds it`,
      `The doorman is created with createLimiter(max, windowSeconds). It gives back a function allow(userId, nowSeconds) that answers true (let in) or false (refuse). The current time is handed to you as a number of seconds, so you do not need a clock. Keep the counts in memory, no database and no libraries are needed.`,
      `## How I will judge it`,
      `My assistant will replay a busy morning of logins and compare each answer with the expected one. The checklist below lists the situations that are checked.`,
    ],
    reqs: reqs.map(([id, text]) => ({ id, text })),
    checks: reqs.map(([id, , code]) => ({ id, code })),
    starter: `// Rate limiter\nfunction createLimiter(max, windowSeconds) {\n  // return function allow(userId, nowSeconds)\n}\n`,
  });
}

function backendSignup(r) {
  const N = pick(r, [6, 8, 10]), A = pick(r, [16, 18, 21]);
  const rules = {
    email: ["email", "must look like name@site.com: one @ with text before it, and a dot after it", (b) => typeof b.email === "string" && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email)],
    password: ["password", `must be at least ${N} characters and contain at least one digit`, (b) => typeof b.password === "string" && b.password.length >= N && /\d/.test(b.password)],
    username: ["username", "must be 3 to 12 characters, only letters and digits", (b) => typeof b.username === "string" && /^[A-Za-z0-9]{3,12}$/.test(b.username)],
    age: ["age", `must be a whole number of ${A} or more`, (b) => Number.isInteger(b.age) && b.age >= A],
  };
  const good = { email: "ann@example.com", password: `secret${"x".repeat(N)}1`, username: "ann99", age: A + 4 };
  const bads = [
    { ...good, email: "ann.example.com" }, { ...good, password: "a1" }, { ...good, password: "nodigitshere".padEnd(N + 2, "z") },
    { ...good, username: "a" }, { ...good, username: "bad name!" }, { ...good, age: A - 1 }, { ...good, age: "30" },
  ];
  const expFields = (b) => Object.keys(rules).filter((k) => !rules[k][2](b));
  const t = (b) => `const r=validateSignup(${lit(b)}); return !!r && r.valid===${expFields(b).length === 0} && ${eq}(Object.keys(r.errors||{}).sort(), ${lit(expFields(b).sort())})`;
  const reqs = [
    ["valid", "A good payload returns { valid: true, errors: {} }.", t(good)],
    ["email", rules.email[0] + " " + rules.email[1] + ".", `return (()=>{${t(bads[0])}})() && (()=>{${t({ ...good, email: "@x.com" })}})()`],
    ["password", rules.password[0] + " " + rules.password[1] + ".", `return (()=>{${t(bads[1])}})() && (()=>{${t(bads[2])}})()`],
    ["username", rules.username[0] + " " + rules.username[1] + ".", `return (()=>{${t(bads[3])}})() && (()=>{${t(bads[4])}})()`],
    ["age", rules.age[0] + " " + rules.age[1] + ". A text like \"30\" is not a number.", `return (()=>{${t(bads[5])}})() && (()=>{${t(bads[6])}})()`],
    ["multi", "Several wrong fields are all reported at once, each with a message text (any non-empty string).", `const b={email:"x",password:"1",username:"!",age:1}; const r=validateSignup(b); return !!r&&r.valid===false&&Object.keys(r.errors).length===4&&Object.values(r.errors).every(m=>typeof m==="string"&&m.length>0)`],
  ];
  const c = who(r);
  return job({
    kind: "js", file: "solution.js", title: "Signup payload validation", params: { N, A }, coins: 75, rep: 16, client: { ...c, biz: pick(r, DEV_BIZ) },
    brief: [
      `Hi, ${c.name} here (${c.role}). When I looked at our customer list yesterday I was shocked. We have people registered with the email "hello", a username that is only a space and a customer who is minus five years old. Our website accepts anything that people type in the registration form, and later our newsletters bounce and our support team cries.`,
      `## What I want`,
      `A "guard" that checks every registration before it is saved. It looks at the four things a new customer types: email, password, username and age. If something is wrong, the guard tells us exactly which thing is wrong, so that the website can show a helpful message next to that box. If everything is fine, the guard simply says OK.`,
      `## What counts as correct`,
      `- Email: it must look like a real address: some text, then @, then a site name with a dot, for example name@site.com.\n- Password: at least ${N} characters long and with at least one digit in it.\n- Username: between 3 and 12 characters, only letters and digits, no spaces or signs.\n- Age: a whole number, and at least ${A}. We cannot accept younger customers. Careful: if the website sends the age as text like "30", that does not count as a number.`,
      `## Other important things`,
      `If several things are wrong at the same time, the guard must report all of them together, not only the first one. A missing box counts as wrong. And whatever strange thing arrives, the guard must never crash, because a crash would take our registration page down.`,
      `## Notes for whoever builds it`,
      `The function is called validateSignup. It receives the filled-in form and gives back whether it is valid (true or false) plus a list of the wrong boxes, each with a short message for the customer.`,
      `## How I will judge it`,
      `My assistant will try good and bad registrations and compare the answers with the checklist below.`,
    ],
    reqs: reqs.map(([id, text]) => ({ id, text })),
    checks: reqs.map(([id, , code]) => ({ id, code })),
    starter: `// Signup validation\nfunction validateSignup(body) {\n  // return { valid, errors }\n}\n`,
  });
}

function mobileFormat(r) {
  const sym = pick(r, ["$", "€", "£"]), J = pick(r, [30, 45, 60]);
  const fp = (c) => `${c < 0 ? "-" : ""}${sym}${(Math.abs(c) / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
  const ta = (s) => (s < J ? "just now" : s < 3600 ? `${Math.max(1, Math.floor(s / 60))}m ago` : s < 86400 ? `${Math.floor(s / 3600)}h ago` : `${Math.floor(s / 86400)}d ago`);
  const money = [0, 5, 1250, 123456, 99999999, -750].map((c) => [c, fp(c)]);
  const times = [0, J - 1, J, 150, 3599, 3600, 7300, 86399, 86400, 400000].map((s) => [s, ta(s)]);
  const reqs = [
    ["money", `formatPrice(cents) turns an amount in cents into text with the ${sym} sign and 2 decimals: 1250 becomes "${fp(1250)}".`, `return [${money.slice(0, 3).map(([c, t]) => `[${c},${lit(t)}]`)}].every(([c,t])=>formatPrice(c)===t)`],
    ["thousands", `Thousands are separated by a comma: 123456 becomes "${fp(123456)}", 99999999 becomes "${fp(99999999)}".`, `return formatPrice(123456)===${lit(fp(123456))} && formatPrice(99999999)===${lit(fp(99999999))}`],
    ["negative", `A negative amount keeps the minus before the sign: -750 becomes "${fp(-750)}".`, `return formatPrice(-750)===${lit(fp(-750))}`],
    ["now", `timeAgo(seconds) answers "just now" for less than ${J} seconds.`, `return timeAgo(0)==="just now" && timeAgo(${J - 1})==="just now" && timeAgo(${J})!=="just now"`],
    ["minhour", `From ${J} seconds up to one hour it answers minutes like "2m ago" (at least 1 minute), up to one day it answers hours like "2h ago".`, `return [${times.slice(2, 8).map(([s, t]) => `[${s},${lit(t)}]`)}].every(([s,t])=>timeAgo(s)===t)`],
    ["days", `From one day on it answers days: 86400 becomes "1d ago", 400000 becomes "${ta(400000)}".`, `return timeAgo(86400)==="1d ago" && timeAgo(400000)===${lit(ta(400000))} && timeAgo(86399)==="23h ago"`],
  ];
  const c = who(r);
  return job({
    kind: "js", file: "solution.js", title: "Price and time helpers for the shopping app", params: { sym, J }, coins: 70, rep: 15, client: { ...c, biz: "a mobile shopping app" },
    brief: [
      `Hi, ${c.name} (${c.role}). We build a shopping app for phones. When our designers looked at all the screens side by side they were horrified: the same product showed "${sym}12.5" on one screen, "12.50 ${sym}" on another and "${sym}12.50" on the third. The same happens with times, some screens say "5 min" and some say "5 minutes ago". It looks careless and customers notice.`,
      `## What I want`,
      `Two tiny helpers that every screen of the app will use, so that prices and times always look identical everywhere.`,
      `## Helper 1: showing a price`,
      `Our server stores money as a whole number of cents, so 1250 means twelve and a half. On screen it must look like ${sym}12.50: the currency sign ${sym} first, always exactly two digits after the dot. Big amounts need commas between thousands to be readable (for example 123456 cents is ${sym}1,234.56). If an amount is negative, the minus sign goes in front of everything: -${sym}7.50.`,
      `## Helper 2: showing "how long ago"`,
      `Under every comment and order we show how long ago it happened. The helper receives the number of seconds that have passed.\n- Less than ${J} seconds: "just now".\n- Up to one hour: minutes, written like "5m ago". Never "0m ago", the smallest is "1m ago".\n- Up to one day: hours, written like "3h ago".\n- Longer: days, written like "2d ago".`,
      `## Notes for whoever builds it`,
      `The two helpers are called formatPrice and timeAgo. Please be careful about the border cases (exactly ${J} seconds, exactly one hour, exactly one day), because that is where our previous developer made mistakes.`,
      `## How I will judge it`,
      `My assistant will test many examples against our design document. The checklist below shows them.`,
    ],
    reqs: reqs.map(([id, text]) => ({ id, text })),
    checks: reqs.map(([id, , code]) => ({ id, code })),
    starter: `// Helpers for the mobile app\nfunction formatPrice(cents) {\n  // return text like "${fp(1250)}"\n}\n\nfunction timeAgo(seconds) {\n  // return "just now", "5m ago", "2h ago" or "3d ago"\n}\n`,
  });
}

function mobilePhone(r) {
  const L = pick(r, [4, 6]), C = pick(r, [30, 45, 60]);
  const mask = (s) => { const d = String(s).replace(/\D/g, ""); return d.length < 10 || d.length > 15 ? "invalid" : "*".repeat(d.length - 4) + d.slice(-4); };
  const reqs = [
    ["mask", `maskPhone(text) removes everything except digits and hides all digits but the last 4 with "*": "+1 (555) 123-4567" becomes "${mask("+1 (555) 123-4567")}".`, `return maskPhone("+1 (555) 123-4567")===${lit(mask("+1 (555) 123-4567"))} && maskPhone("5551234567")===${lit(mask("5551234567"))}`],
    ["invalid", `If there are fewer than 10 or more than 15 digits, maskPhone returns "invalid".`, `return maskPhone("12345")==="invalid" && maskPhone("1234567890123456")==="invalid" && maskPhone("")==="invalid"`],
    ["otp", `isValidOtp(code) is true only for a string of exactly ${L} digits.`, `return isValidOtp(${lit("1".repeat(L))})===true && isValidOtp(${lit("1".repeat(L - 1))})===false && isValidOtp(${lit("1".repeat(L + 1))})===false && isValidOtp(${lit("12a" + "4".repeat(L - 3))})===false && isValidOtp(${lit("1".repeat(L)).replace(/"/g, "")})===false`],
    ["resend", `canResend(lastSentSeconds, nowSeconds) is true when at least ${C} seconds have passed.`, `return canResend(100, ${100 + C})===true && canResend(100, ${100 + C - 1})===false && canResend(100, 500)===true`],
    ["first", "If the code was never sent (lastSentSeconds is null), canResend is true.", `return canResend(null, 5)===true`],
  ];
  const c = who(r);
  return job({
    kind: "js", file: "solution.js", title: "Phone number and one-time code helpers", params: { L, C }, coins: 70, rep: 15, client: { ...c, biz: "a mobile banking app" },
    brief: [
      `Hello, I'm ${c.name}, ${c.role} of a small app where people sign in with their phone number. We have been getting angry reviews: "the app shows my whole number on screen" and "I pressed Send again and got ten SMS". Each of these has a small piece of logic behind it and each one is broken today.`,
      `## What I want`,
      `Three small helpers for the sign-in screen.`,
      `## Helper 1: hiding the phone number`,
      `People type numbers in all possible ways: "+1 (555) 123-4567", "555 123 4567", with dashes and brackets. When we show the number back on screen, we want to hide it for privacy. Remove everything that is not a digit, then replace all digits with a star "*" except the last 4, which stay visible. A real phone number has between 10 and 15 digits. If it has fewer or more, we show the word "invalid".`,
      `## Helper 2: checking the code from the SMS`,
      `We send a code of exactly ${L} digits. The code is valid only if it has exactly ${L} characters and every one of them is a digit. Letters, spaces or a code that is too short or too long are not valid.`,
      `## Helper 3: the "Send again" button`,
      `The button may only be pressed again when at least ${C} seconds passed since the last SMS. If we never sent an SMS yet, the button must be pressable right away.`,
      `## Notes for whoever builds it`,
      `The helpers are called maskPhone, isValidOtp and canResend. The last one receives the time of the last SMS (or nothing if there was none) and the time now, both as numbers of seconds.`,
      `## How I will judge it`,
      `My assistant will try many numbers and codes. The checklist below shows the situations.`,
    ],
    reqs: reqs.map(([id, text]) => ({ id, text })),
    checks: reqs.map(([id, , code]) => ({ id, code })),
    starter: `// Login helpers\nfunction maskPhone(text) {\n}\n\nfunction isValidOtp(code) {\n}\n\nfunction canResend(lastSentSeconds, nowSeconds) {\n}\n`,
  });
}

function mobileQueue(r) {
  const c = who(r);
  const reqs = [
    ["api", "createQueue() returns an object with add(item), size() and flush(send).", `const q=createQueue(); return typeof q.add==="function"&&typeof q.size==="function"&&typeof q.flush==="function"&&q.size()===0`],
    ["size", "size() tells how many items wait in the queue.", `const q=createQueue(); q.add("a"); q.add("b"); return q.size()===2`],
    ["order", "flush(send) calls send(item) for each item in the order they were added, waiting for each one (send returns a promise), and returns the number of sent items. The queue is then empty.", `const q=createQueue(); ["a","b","c"].forEach(x=>q.add(x)); const seen=[]; const n=await q.flush(async x=>{await sleep(5); seen.push(x);}); return n===3&&${eq}(seen,["a","b","c"])&&q.size()===0`],
    ["stop", "If send fails (throws or rejects) for an item, flush stops. The failed item and all after it stay in the queue. flush returns the count of items that were sent before the failure.", `const q=createQueue(); ["a","b","c","d"].forEach(x=>q.add(x)); const seen=[]; const n=await q.flush(async x=>{ if(x==="c") throw new Error("offline"); seen.push(x); }); return n===2&&${eq}(seen,["a","b"])&&q.size()===2`],
    ["retry", "A later flush sends the items that stayed, in the same order.", `const q=createQueue(); ["a","b","c"].forEach(x=>q.add(x)); let fail=true; const seen=[]; const send=async x=>{ if(x==="b"&&fail){fail=false; throw new Error("x");} seen.push(x); }; await q.flush(send); const n=await q.flush(send); return n===2&&${eq}(seen,["a","b","c"])&&q.size()===0`],
  ];
  return job({
    kind: "js", file: "solution.js", title: "Offline queue for a chat app", params: {}, coins: 85, rep: 19, client: { ...c, biz: "a mobile chat app" },
    brief: [
      `Hi, ${c.name} (${c.role}). We make a chat app for phones. Our users love it, but they have one big complaint: "I wrote my message in the metro, the signal disappeared and my message vanished". Losing a message is the worst thing that can happen to a chat app, and every week I get angry emails about it.`,
      `## What I want`,
      `A "waiting room" for messages. When the internet is gone, new messages wait politely in the room, in the order they were written. When the internet is back, the app sends them one after another. If the connection breaks again in the middle, the messages that were not sent yet must simply stay in the room and wait for the next attempt.`,
      `## The rules of the waiting room`,
      `- Messages are added one by one. We must always be able to ask how many are waiting.\n- When we start sending, the messages go out one at a time, in the same order as they were added. We wait until one is delivered before sending the next.\n- When all were delivered, the room is empty and we get the number of sent messages.\n- If sending fails for one message (no signal), we stop immediately. The failed message and all messages after it stay in the room, nothing is lost and nothing is sent twice. We get the number of messages that were delivered before the failure.\n- Next time we try, the remaining messages go out in the same order as before.`,
      `## Notes for whoever builds it`,
      `The waiting room is created with createQueue(). It offers add, size and flush. The app gives flush a function that sends one message and answers later with success or failure. Please do not use any extra libraries.`,
      `## How I will judge it`,
      `My assistant will simulate a bad metro ride with broken connections and look at the order of the messages. The checklist below lists what is checked.`,
    ],
    reqs: reqs.map(([id, text]) => ({ id, text })),
    checks: reqs.map(([id, , code]) => ({ id, code })),
    starter: `// Offline queue\nfunction createQueue() {\n  // return { add(item), size(), async flush(send) }\n}\n`,
  });
}

function aiMetrics(r) {
  const c = who(r);
  const pr = (a, p) => {
    let tp = 0, fp = 0, fn = 0;
    a.forEach((x, i) => { if (p[i] === 1 && x === 1) tp++; else if (p[i] === 1) fp++; else if (x === 1) fn++; });
    const pre = tp + fp ? tp / (tp + fp) : 0, rec = tp + fn ? tp / (tp + fn) : 0, f1 = pre + rec ? (2 * pre * rec) / (pre + rec) : 0;
    return { precision: r2(pre), recall: r2(rec), f1: r2(f1) };
  };
  const a1 = [1, 0, 1, 1, 0, 1, 0, 0], p1 = [1, 0, 0, 1, 1, 1, 0, 1], a2 = [0, 0, 0, 0], p2 = [1, 0, 0, 1], a3 = [1, 1, 0], p3 = [0, 0, 0];
  const t = (a, p) => `const r=precisionRecall(${lit(a)}, ${lit(p)}); const e=${lit(pr(a, p))}; return !!r&&${near("r.precision", "e.precision")}&&${near("r.recall", "e.recall")}&&${near("r.f1", "e.f1")}`;
  const reqs = [
    ["precision", `precision = correct positive predictions / all positive predictions (example below gives ${pr(a1, p1).precision}).`, t(a1, p1)],
    ["recall", `recall = correct positive predictions / all real positives (example gives ${pr(a1, p1).recall}).`, t(a1, p1)],
    ["f1", "f1 = 2 × precision × recall / (precision + recall).", t([1, 1, 1, 0, 0, 1], [1, 0, 1, 0, 1, 1])],
    ["noPred", "If the model predicts no positives at all, precision, recall and f1 are all 0 (no division by zero, no NaN).", t(a3, p3)],
    ["noReal", "If there are no real positives, recall and f1 are 0 too.", t(a2, p2)],
    ["round", "Every value is rounded to 2 decimals.", `const r=precisionRecall(${lit([1, 0, 0, 1, 1, 0, 1])}, ${lit([1, 1, 0, 0, 1, 0, 1])}); return !!r&&[r.precision,r.recall,r.f1].every(v=>Number.isFinite(v)&&Math.abs(v*100-Math.round(v*100))<1e-9)`],
  ];
  return job({
    kind: "js", file: "solution.js", title: "Quality metrics for a spam filter", params: {}, coins: 80, rep: 18, client: { ...c, biz: "a spam filtering startup" },
    brief: [
      `Hello, ${c.name} (${c.role}). We built a program that decides whether an email is spam. It works quite well and my boss asked me: "how good is it, really?". I proudly said "99% correct!" and my colleague laughed at me. He explained that only about 1 email in 100 is spam, so a program that always says "not spam" would also be 99% correct and totally useless. I felt silly and I want to do this properly.`,
      `## What I want`,
      `Three honest numbers that show how good the program is at finding spam.`,
      `- Precision: when the program says "this is spam", how often is it really spam? (spam found correctly, divided by everything the program called spam)\n- Recall: of all the spam that really exists, how much did the program find? (spam found correctly, divided by all real spam)\n- F1: one single number that mixes the two above. Calculate it as 2 times precision times recall, divided by precision plus recall.`,
      `## The data`,
      `For each email we know the truth (1 means spam, 0 means normal) and the program's guess (also 1 or 0). The two lists have the same length and the same order, so the first truth belongs to the first guess.`,
      `## Special situations`,
      `Sometimes the program never says "spam" at all, or there is no real spam in the list. A division by zero must not happen. In such cases the three numbers are simply 0. Round every number to 2 decimals, my boss does not like long numbers.`,
      `## Notes for whoever builds it`,
      `The function is called precisionRecall. It receives the list of truths and the list of guesses and returns the three values named precision, recall and f1. No extra libraries, please.`,
      `## How I will judge it`,
      `My assistant will compare your numbers with those from a calculator. The checklist below lists the cases.`,
    ],
    reqs: reqs.map(([id, text]) => ({ id, text })),
    checks: reqs.map(([id, , code]) => ({ id, code })),
    starter: `// Spam filter metrics\nfunction precisionRecall(actual, predicted) {\n  // return { precision, recall, f1 }\n}\n`,
  });
}

function aiScale(r) {
  const c = who(r);
  const mm = (v) => { const lo = Math.min(...v), hi = Math.max(...v); return v.map((x) => (hi === lo ? 0 : Math.round(((x - lo) / (hi - lo)) * 1000) / 1000)); };
  const zs = (v) => { const m = v.reduce((a, b) => a + b, 0) / v.length; const sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length); return v.map((x) => (sd === 0 ? 0 : Math.round(((x - m) / sd) * 1000) / 1000)); };
  const v1 = [12, 18, 25, 30, 41], v2 = [3, 3, 3], v3 = [-5, 0, 5, 10], v4 = [2, 4, 4, 4, 5, 5, 7, 9];
  const reqs = [
    ["minmax", "minMax(values) scales numbers to the range 0..1: the smallest becomes 0, the largest 1, the rest in between.", `return ${eq}(minMax(${lit(v1)}), ${lit(mm(v1))})`],
    ["round3", "Results are rounded to 3 decimals.", `return ${eq}(minMax(${lit([1, 2, 4])}), ${lit(mm([1, 2, 4]))})`],
    ["negative", "It works with negative numbers.", `return ${eq}(minMax(${lit(v3)}), ${lit(mm(v3))})`],
    ["same", "If all numbers are equal, minMax returns zeros (not NaN).", `return ${eq}(minMax(${lit(v2)}), [0,0,0])`],
    ["zscore", "zScore(values) gives (x - mean) / standard deviation. Use the population standard deviation (divide by n). Rounded to 3 decimals.", `return ${eq}(zScore(${lit(v4)}), ${lit(zs(v4))})`],
    ["zsame", "If the standard deviation is 0, zScore returns zeros. An empty array returns an empty array for both functions.", `return ${eq}(zScore(${lit(v2)}), [0,0,0]) && ${eq}(zScore([]), []) && ${eq}(minMax([]), [])`],
  ];
  return job({
    kind: "js", file: "solution.js", title: "Feature scaling for a price model", params: {}, coins: 80, rep: 18, client: { ...c, biz: "a real-estate price prediction team" },
    brief: [
      `Hi, I'm ${c.name}, ${c.role}. Our data team is teaching a program to guess house prices. They told me something I did not understand at first: the program pays much more attention to big numbers. A house area like 120 completely overshadows the number of rooms like 3, even though the rooms matter a lot. The fix, they said, is to put all columns of numbers on the same scale before training. Nobody has time to write this, so I am asking you.`,
      `## What I want`,
      `Two ways of putting a list of numbers on the same scale.`,
      `## Way 1: squeeze between 0 and 1`,
      `The smallest number in the list becomes 0, the largest becomes 1, and all others land in between, in proportion. For example the list 10, 20, 30 turns into 0, 0.5, 1.`,
      `## Way 2: "how unusual is each number?"`,
      `Every number becomes "how far is it from the average, measured in typical steps". Take the average of the list, then the typical spread (the standard deviation, calculated by dividing by the number of values), and give back (number minus average) divided by the spread. After this the new list has an average of 0.`,
      `## Special situations`,
      `- Both ways give back a new list of the same length. The original list must stay untouched.\n- Negative numbers are fine.\n- If all numbers are equal, there is nothing to scale. Give back zeros, never a broken value.\n- An empty list gives back an empty list.\n- Round every result to 3 decimals.`,
      `## Notes for whoever builds it`,
      `The two functions are called minMax and zScore. No extra libraries, please.`,
      `## How I will judge it`,
      `My team will compare your output with their own calculation. The checklist below shows the cases.`,
    ],
    reqs: reqs.map(([id, text]) => ({ id, text })),
    checks: reqs.map(([id, , code]) => ({ id, code })),
    starter: `// Feature scaling\nfunction minMax(values) {\n}\n\nfunction zScore(values) {\n}\n`,
  });
}

function aiText(r) {
  const c = who(r);
  const stop = ["the", "a", "is", "and", "of", "to", "in"];
  const tok = (t) => t.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length >= 2 && !stop.includes(w));
  const top = (t, n) => { const m = {}; tok(t).forEach((w) => (m[w] = (m[w] || 0) + 1)); return Object.entries(m).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, n); };
  const s1 = "The delivery was fast, and the DELIVERY guy is nice!", s2 = "Great phone. Great screen, great battery; bad camera... camera is bad.";
  const reqs = [
    ["lower", `tokenize(text) lowercases the text and returns an array of words.`, `return ${eq}(tokenize("Hello World"), ["hello","world"])`],
    ["punct", "Punctuation is removed: only letters and digits stay in words, everything else separates words.", `return ${eq}(tokenize(${lit(s1)}), ${lit(tok(s1))})`],
    ["stop", `These stop words are removed: ${stop.join(", ")}. Words shorter than 2 characters are removed too.`, `return ${eq}(tokenize("The cat is in a box of 5 x"), ${lit(tok("The cat is in a box of 5 x"))})`],
    ["count", "topWords(text, n) returns the n most frequent words as [word, count] pairs, most frequent first.", `return ${eq}(topWords(${lit(s2)}, 2), ${lit(top(s2, 2))})`],
    ["tie", "Words with the same count are ordered alphabetically.", `return ${eq}(topWords(${lit(s2)}, 5), ${lit(top(s2, 5))})`],
    ["empty", "Empty text gives an empty array in both functions.", `return ${eq}(tokenize(""), []) && ${eq}(topWords("", 3), [])`],
  ];
  return job({
    kind: "js", file: "solution.js", title: "Text cleaning for a review analyzer", params: { stop }, coins: 80, rep: 18, client: { ...c, biz: "a customer review analysis tool" },
    brief: [
      `Hello, ${c.name} (${c.role}) here. Every day thousands of customers write reviews about our products. Nobody can read them all, so I want to learn which words customers use most. If "delivery" appears everywhere, delivery is what people care about. If "broken" appears a lot, we have a quality problem. The first step is always the same: clean the text, so a computer can count the words fairly.`,
      `## What I want`,
      `Two helpers that work together.`,
      `## Helper 1: cleaning one review into a list of words`,
      `- Everything becomes small letters, so "Great" and "great" are the same word.\n- Punctuation like commas, dots and exclamation marks disappears. Anything that is not a letter or a digit just separates words.\n- Very common little words carry no meaning, so they are removed: ${stop.join(", ")}.\n- Words with only one character are removed as well.\n- What stays is a list of words in the order of the review.`,
      `## Helper 2: the most popular words`,
      `Take a review, clean it with the first helper and count how many times each word appears. Give back the top few words with their counts, the most frequent first. If two words have the same count, put them in alphabetical order, so that the result is always the same.`,
      `## Special situations`,
      `An empty review gives an empty list in both helpers.`,
      `## Notes for whoever builds it`,
      `The helpers are called tokenize and topWords. The second one also receives how many top words we want. No extra libraries, please.`,
      `## How I will judge it`,
      `My assistant will compare your results with a list prepared by hand. The checklist below lists the cases.`,
    ],
    reqs: reqs.map(([id, text]) => ({ id, text })),
    checks: reqs.map(([id, , code]) => ({ id, code })),
    starter: `// Text cleaning\nfunction tokenize(text) {\n}\n\nfunction topWords(text, n) {\n}\n`,
  });
}

// ---------------------------------------------------------------- SQL (Data), runs on the simulator company database
function sqlCustomers(r) {
  const city = pick(r, ["Boston", "Austin", "Denver"]);
  const c = who(r);
  const ref = `SELECT c.name AS name, COUNT(o.id) AS order_count FROM customers c LEFT JOIN orders o ON o.customer_id = c.id AND o.status <> 'cancelled' WHERE c.city = '${city}' GROUP BY c.id ORDER BY order_count DESC, c.name ASC`;
  return job({
    kind: "sql", file: "query.sql", title: `Customers from ${city} and their orders`, params: { city }, coins: 75, rep: 17, client: { ...c, biz: "an online store" }, ref, ordered: true,
    brief: [
      `Hello, ${c.name}, ${c.role}. I am planning a campaign for customers in ${city}: a small gift and a personal message. Before I spend money I want to know who our customers there are and how active each one is. I am not a technical person, and I cannot read our database myself, so I need you to ask it the question for me.`,
      `## What I want to see`,
      `A list of all our customers who live in ${city}. Next to each name I want to see how many orders that customer has made with us.`,
      `## Rules I care about`,
      `- Only customers from ${city}. Nobody from other cities.\n- Cancelled orders do not count, because a cancelled order is not a real purchase.\n- A customer who has never ordered anything (or only cancelled orders) must still be in my list with the number 0. I want to send them a special offer to wake them up.\n- The most active customers come first. If two customers have the same number of orders, put them in alphabetical order by name (A to Z).`,
      `## How it should look`,
      `Two columns only. The first column has the customer's name and is called "name". The second has the number of orders and is called "order_count".`,
      `## Where the data lives`,
      `Our company database has four tables: customers, products, orders and order_items. You can look at them in the SQL Studio. One query is enough, I do not need anything else.`,
      `## How I will judge it`,
      `I will compare your list with the numbers my sales team counted by hand. The checklist below shows the three things I will check: the columns, the rows and the order.`,
    ],
    reqs: [
      { id: "cols", text: 'The result has exactly two columns named "name" and "order_count".' },
      { id: "rows", text: `The rows are the right ones: customers from ${city}, cancelled orders not counted, customers with 0 orders included.` },
      { id: "order", text: "The rows are in the requested order (most orders first, then name A to Z)." },
    ],
    checks: [{ id: "cols" }, { id: "rows" }, { id: "order" }],
    starter: "-- Write your query here and run the checks.\nSELECT\n",
  });
}
function sqlRevenue(r) {
  const T = pick(r, [1000, 1300, 2000]);
  const c = who(r);
  const ref = `SELECT p.category AS category, ROUND(SUM(p.price * oi.quantity), 2) AS revenue FROM order_items oi JOIN products p ON p.id = oi.product_id JOIN orders o ON o.id = oi.order_id WHERE o.status IN ('paid','shipped') GROUP BY p.category HAVING revenue >= ${T} ORDER BY revenue DESC`;
  return job({
    kind: "sql", file: "query.sql", title: "Revenue per product category", params: { T }, coins: 85, rep: 19, client: { ...c, biz: "an online store" }, ref, ordered: true,
    brief: [
      `Hi, ${c.name} (${c.role}) here. Every month my assistant spends a whole afternoon copying numbers into a spreadsheet to find out which kinds of products bring us money. She makes small mistakes, and I make big decisions from her numbers, which scares me. I want the answer in one second, and I want it to be right.`,
      `## What I want to see`,
      `For every product category (like furniture, lighting and so on), how much money we earned in total.`,
      `## How money is counted`,
      `- The money from one sold item is its price multiplied by the quantity sold.\n- Only orders that are "paid" or "shipped" count, because those brought us real money. Pending and cancelled orders do not.\n- Round the amount of every category to 2 decimals.`,
      `## What I want to see and what not`,
      `I am not interested in small categories. Show only categories that earned ${T} or more. The richest category goes first, then the next one, and so on.`,
      `## How it should look`,
      `Two columns. The first has the name of the category and is called "category". The second has the money and is called "revenue".`,
      `## Where the data lives`,
      `Our company database has four tables: customers, products, orders and order_items. You can look at them in the SQL Studio. One query is enough.`,
      `## How I will judge it`,
      `I will compare your numbers with my assistant's latest sheet (she is good at big categories, so the top ones must match exactly). The checklist below shows what I check: the columns, the rows and the order.`,
    ],
    reqs: [
      { id: "cols", text: 'The result has exactly two columns named "category" and "revenue".' },
      { id: "rows", text: `The rows and amounts are right: only paid and shipped orders, revenue rounded to 2 decimals, only categories with ${T} or more.` },
      { id: "order", text: "The biggest revenue is first." },
    ],
    checks: [{ id: "cols" }, { id: "rows" }, { id: "order" }],
    starter: "-- Write your query here and run the checks.\nSELECT\n",
  });
}
function sqlTop(r) {
  const X = pick(r, [1800, 2000, 2400]);
  const c = who(r);
  const ref = `SELECT c.name AS name, ROUND(SUM(p.price * oi.quantity), 2) AS total_spent FROM customers c JOIN orders o ON o.customer_id = c.id JOIN order_items oi ON oi.order_id = o.id JOIN products p ON p.id = oi.product_id WHERE o.status <> 'cancelled' GROUP BY c.id HAVING total_spent > ${X} ORDER BY total_spent DESC`;
  return job({
    kind: "sql", file: "query.sql", title: "Our best customers by total spending", params: { X }, coins: 90, rep: 20, client: { ...c, biz: "an online store" }, ref, ordered: true,
    brief: [
      `Hi, ${c.name} (${c.role}) here. Once a year we send a thank-you gift to the customers who spent the most with us. Until now I decided by "gut feeling", and last year one of our best customers was forgotten and was very hurt. This year I want to decide with real numbers.`,
      `## What I want to see`,
      `The list of our best customers, with the total amount of money each one has spent with us.`,
      `## How the amount is counted`,
      `- For every customer, add up everything they bought: the price of each item multiplied by the quantity, for all their orders together.\n- Cancelled orders do not count, because that money never came to us.\n- Round the total to 2 decimals.`,
      `## Who gets into the list`,
      `Only customers who spent MORE than ${X}. A customer who spent exactly ${X} is not in the list. The biggest spender comes first, then the second, and so on.`,
      `## How it should look`,
      `Two columns. The first has the customer's name and is called "name". The second has the total money and is called "total_spent".`,
      `## Where the data lives`,
      `Our company database has four tables: customers, products, orders and order_items. You can look at them in the SQL Studio. One query is enough.`,
      `## How I will judge it`,
      `I know our top three customers by heart, so they must be in the right order at the top. The checklist below shows what I check: the columns, the rows and the order.`,
    ],
    reqs: [
      { id: "cols", text: 'The result has exactly two columns named "name" and "total_spent".' },
      { id: "rows", text: `The right customers and amounts: cancelled orders are not counted, the sum is rounded to 2 decimals and only totals above ${X} appear.` },
      { id: "order", text: "The biggest spender is first." },
    ],
    checks: [{ id: "cols" }, { id: "rows" }, { id: "order" }],
    starter: "-- Write your query here and run the checks.\nSELECT\n",
  });
}

// ---------------------------------------------------------------- Config text (DevOps, Cybersecurity); graded by patterns, also on the server
const cfg = (id, text, re, flags = "im") => ({ id, text, re, flags });
const configJob = (o, items) => job({ ...o, kind: "config", reqs: items.map(({ id, text }) => ({ id, text })), checks: items.map(({ id, re, flags, not }) => ({ id, re, flags, not })) });

function devDocker(r) {
  const N = pick(r, [18, 20, 22]), port = pick(r, [3000, 4000, 8080]), c = who(r);
  const entry = pick(r, ["server.js", "index.js", "app.js"]);
  return configJob({ file: "Dockerfile", title: "Dockerfile for our Node.js API", params: { N, port, entry }, coins: 80, rep: 18, client: { ...c, biz: pick(r, DEV_BIZ) },
    brief: [
      `Hi, ${c.name} (${c.role}). I have a painful story. Our app works perfectly on the laptop of the developer who wrote it. When we gave it to a second developer, it did not start. When we put it on a server, it did not start either. Every time we spend two days on "but it works on my machine". I was told there is a way to pack the app with everything it needs into one box that works the same everywhere.`,
      `## What I want`,
      `The recipe for that box (this is called a Dockerfile). Anyone who follows the recipe gets exactly the same running app.`,
      `## What the app needs`,
      `- It is a Node.js program, and it needs version ${N} of Node.\n- It listens for visitors on port ${port}.\n- It is started with the command "node ${entry}".\n- It uses the usual package list that comes with it (package.json and package-lock.json).`,
      `## What I care about`,
      `- The box must be small, so it downloads fast. I was told to use the "alpine" kind of Node, which is the light one.\n- When only our own code changes (which happens every day), rebuilding the box should be quick. I was told this works when the package list is installed first and our own code is copied after that.\n- Security is important: the app must not run with full administrator rights inside the box. Use the normal "node" user.`,
      `## How I will judge it`,
      `My IT contact will read your recipe line by line and tick off the checklist below. The order of lines and your extra helpful lines are up to you.`,
    ],
    starter: "# Dockerfile\n",
  }, [
    cfg("base", `The image is based on Node ${N} alpine (a FROM line with node:${N}-alpine, any extra minor version is fine).`, `^\\s*FROM\\s+node:${N}(\\.\\d+)*(\\.\\d+)*-alpine`),
    cfg("workdir", "The working folder is /app (WORKDIR).", "^\\s*WORKDIR\\s+/app\\b"),
    cfg("deps", "package.json and package-lock.json are copied and \"npm ci\" (or npm install) runs before the rest of the source is copied.", "^\\s*COPY\\s+package(\\*|\\.json)[^\\n]*\\n(?:[^\\n]*\\n)*?\\s*RUN\\s+npm\\s+(ci|install)[^\\n]*\\n(?:[^\\n]*\\n)*?\\s*COPY\\s+\\.\\s+\\.", "im"),
    cfg("port", `The container documents port ${port} (EXPOSE).`, `^\\s*EXPOSE\\s+${port}\\b`),
    cfg("user", "The app does not run as root (USER node).", "^\\s*USER\\s+(node|\\d{3,})\\b"),
    cfg("cmd", `The start command is node ${entry} (CMD in JSON form or ENTRYPOINT).`, `^\\s*(CMD|ENTRYPOINT)\\s+\\[?\\s*"?node"?\\s*,?\\s*"?${entry.replace(".", "\\.")}"?\\s*\\]?`),
  ]);
}
function devNginx(r) {
  const domain = pick(r, ["shop.example.com", "api.example.org", "app.example.net"]), port = pick(r, [3000, 5000, 8080]), M = pick(r, [5, 10, 20]), c = who(r);
  return configJob({ file: "nginx.conf", title: "Nginx reverse proxy for our app", params: { domain, port, M }, coins: 80, rep: 18, client: { ...c, biz: pick(r, DEV_BIZ) },
    brief: [
      `Hello, ${c.name}, ${c.role}. Our website lives on a server in a small program that listens on port ${port}. But customers do not want to type numbers, they want to type ${domain} and arrive. We use a program called Nginx as a "receptionist" in front of our website: it receives the visitors and sends them to the right room. Our receptionist has no instructions yet.`,
      `## What I want`,
      `The instructions for the receptionist (an Nginx "server block").`,
      `## What the receptionist must do`,
      `- Listen to normal website visitors on the normal address port, which is port 80.\n- Only answer for our name ${domain}.\n- Pass every visitor to our app, which runs on the same machine on port ${port}.\n- Allow customers to upload files up to ${M} MB, because they send photos. Bigger uploads must be refused.\n- Make pages smaller before sending them, so that the site feels faster (compression).\n- Tell browsers that our pages must not be shown inside frames of other websites. This protects us from a trick where bad sites pretend to be us.`,
      `## How it should be written`,
      `Write it the way a real configuration file looks, with every instruction ending in a semicolon, all inside one "server" block.`,
      `## How I will judge it`,
      `My IT contact will read it line by line and tick off the checklist below.`,
    ],
    starter: "# nginx server block\nserver {\n\n}\n",
  }, [
    cfg("server", "The configuration contains a server { ... } block.", "^\\s*server\\s*\\{[\\s\\S]*\\}"),
    cfg("listen", "It listens on port 80.", "^\\s*listen\\s+(\\[::\\]:)?80\\s*;"),
    cfg("name", `server_name is ${domain}.`, `^\\s*server_name\\s+[^;]*\\b${domain.replace(/\./g, "\\.")}\\b[^;]*;`),
    cfg("proxy", `Requests go to the app on port ${port} (proxy_pass to localhost or 127.0.0.1).`, `^\\s*proxy_pass\\s+http://(localhost|127\\.0\\.0\\.1):${port}[^;]*;`),
    cfg("size", `Uploads up to ${M} MB are allowed (client_max_body_size ${M}m).`, `^\\s*client_max_body_size\\s+${M}\\s*[mM]\\s*;`),
    cfg("gzip", "Compression is turned on (gzip on).", "^\\s*gzip\\s+on\\s*;"),
    cfg("frame", "The header X-Frame-Options is added with the value DENY or SAMEORIGIN (add_header).", "^\\s*add_header\\s+X-Frame-Options\\s+\"?(DENY|SAMEORIGIN)\"?\\s*(always)?\\s*;"),
  ]);
}
function devCi(r) {
  const N = pick(r, [18, 20, 22]), c = who(r), br = pick(r, ["main", "master"]);
  return configJob({ file: "ci.yml", title: "GitHub Actions pipeline for tests and build", params: { N, br }, coins: 85, rep: 19, client: { ...c, biz: pick(r, DEV_BIZ) },
    brief: [
      `Hi, ${c.name} (${c.role}) here. A bad thing happened last week. A developer saved a change that broke the site and nobody noticed for hours. Customers found out before we did. I do not want this to ever happen again. I was told robots can check every change automatically before it goes live, and that GitHub has such robots built in.`,
      `## What I want`,
      `The instructions for the robot (a GitHub Actions workflow, saved as a YAML file). Every time someone saves a change, the robot should test our program and check that it can be built. If something fails, we find out at once.`,
      `## When the robot should work`,
      `- Every time someone saves a change to our main branch, which is called "${br}".\n- Also every time someone proposes a change for review (a pull request).`,
      `## What the robot should do, in this order`,
      `- Work on a fresh Ubuntu computer (the latest one).\n- Download our code.\n- Install Node.js version ${N}.\n- Install the packages of our project in the strict, repeatable way (npm ci).\n- Run our tests (npm test).\n- Build the project (npm run build).`,
      `## Notes for whoever builds it`,
      `Give the workflow a name. Please use the real, official helper steps from GitHub (actions/checkout to download the code and actions/setup-node to install Node). The file is written in YAML, where the indentation (spaces at the start of lines) is part of the meaning, so be careful with it.`,
      `## How I will judge it`,
      `My IT contact will read the file and tick off the checklist below.`,
    ],
    starter: "# .github/workflows/ci.yml\nname: CI\n",
  }, [
    cfg("name", "The workflow has a name (name:).", "^name\\s*:\\s*\\S+"),
    cfg("push", `It runs on push to the ${br} branch (on: push: branches: [${br}]).`, `on\\s*:[\\s\\S]*?push\\s*:[\\s\\S]*?branches\\s*:\\s*(\\[[^\\]]*\\b${br}\\b[^\\]]*\\]|-\\s*"?${br}"?)`),
    cfg("pr", "It also runs on pull_request.", "pull_request\\s*:?"),
    cfg("runs", "The job runs on ubuntu-latest (runs-on).", "runs-on\\s*:\\s*ubuntu-latest"),
    cfg("checkout", "The code is fetched with actions/checkout.", "uses\\s*:\\s*actions/checkout@"),
    cfg("node", `Node ${N} is installed with actions/setup-node (node-version: ${N}).`, `uses\\s*:\\s*actions/setup-node@[\\s\\S]*?node-version\\s*:\\s*['"]?${N}(\\.x)?['"]?`),
    cfg("ci", "Dependencies are installed with npm ci.", "run\\s*:\\s*npm\\s+ci\\b"),
    cfg("test", "Tests run with npm test.", "run\\s*:\\s*npm\\s+(run\\s+)?test\\b"),
    cfg("build", "The build runs with npm run build.", "run\\s*:\\s*npm\\s+run\\s+build\\b"),
  ]);
}
function cySsh(r) {
  const port = pick(r, [2222, 2200, 22022]), user = pick(r, ["deploy", "admin", "ops"]), T = pick(r, [2, 3]), c = who(r);
  return configJob({ file: "sshd_config", title: "Harden the SSH server", params: { port, user, T }, coins: 85, rep: 19, client: { ...c, biz: pick(r, DEV_BIZ) },
    brief: [
      `Hello, ${c.name}, ${c.role}. I looked at the security report of our server yesterday and was shocked. Every day, thousands of strangers from all over the world try to log in to our server by guessing passwords. So far nobody has succeeded. But I do not want to wait until somebody does. I was told the "front door" of our server (it is called SSH) is open much too wide.`,
      `## What I want`,
      `The settings for that front door (the sshd_config file), with all the sensible protections turned on.`,
      `## The protections I was told about`,
      `- Nobody may log in as "root", the all-powerful administrator. This is the first name every attacker tries.\n- Passwords may not be used to log in at all. Only the secret keys that our team owns.\n- The door should not be on its usual place (port 22), because all attackers knock there. Move it to port ${port}. Port 22 must not be used anywhere.\n- Only one person should be allowed in: the account called "${user}". Nobody else.\n- If someone makes ${T} wrong tries in one visit, the server hangs up on them.\n- A feature that shows remote windows (X11 forwarding) is not needed for us, so it must be off.`,
      `## How it should be written`,
      `One setting per line, in the usual form "Name value". Lines that begin with # are only comments and are ignored.`,
      `## How I will judge it`,
      `My IT contact will read the file and tick off the checklist below.`,
    ],
    starter: "# /etc/ssh/sshd_config\n",
  }, [
    cfg("root", "Root cannot log in (PermitRootLogin no).", "^\\s*PermitRootLogin\\s+no\\b"),
    cfg("pass", "Password logins are off (PasswordAuthentication no).", "^\\s*PasswordAuthentication\\s+no\\b"),
    cfg("key", "Key logins are on (PubkeyAuthentication yes).", "^\\s*PubkeyAuthentication\\s+yes\\b"),
    cfg("port", `The server listens on port ${port} and not on 22.`, `^\\s*Port\\s+${port}\\b`),
    cfg("noport22", "Port 22 is not used anywhere.", "^\\s*Port\\s+22\\b", "im"),
    cfg("user", `Only ${user} may log in (AllowUsers ${user}).`, `^\\s*AllowUsers\\s+${user}\\s*$`),
    cfg("tries", `A connection is closed after at most ${T} tries (MaxAuthTries ${T} or lower).`, `^\\s*MaxAuthTries\\s+[1-${T}]\\s*$`),
    cfg("x11", "X11 forwarding is off (X11Forwarding no).", "^\\s*X11Forwarding\\s+no\\b"),
  ].map((x) => (x.id === "noport22" ? { ...x, not: true } : x)));
}
function cyFirewall(r) {
  const office = `${pick(r, [203, 198, 192])}.${int(r, 1, 250)}.${int(r, 1, 250)}.${int(r, 1, 250)}`, c = who(r);
  const sp = pick(r, [22, 2222]);
  const q = office.replace(/\./g, "\\.");
  return configJob({ file: "firewall.sh", title: "Linux firewall rules for a web server", params: { office, sp }, coins: 85, rep: 19, client: { ...c, biz: pick(r, DEV_BIZ) },
    brief: [
      `Hi, ${c.name} (${c.role}). We just rented a new computer in a data centre to host our website. When our consultant checked it, he said: "all the doors are open, anybody in the world can try anything". That sounded terrible. I want a security guard (a firewall) for the server, with clear rules about who may enter and who may not.`,
      `## What I want`,
      `A small script with the firewall rules (iptables commands). I want each rule on its own line so my team can read it.`,
      `## Who may enter`,
      `- Everybody on the internet may open our website. That means two doors: port 80 for normal visits and port 443 for secure visits.\n- Our team needs to log in remotely (SSH, which uses port ${sp}). But this door must open ONLY for our office, which has the address ${office}. Nobody else in the world may use it.\n- When our server itself starts a conversation (for example to download updates), the answers must be allowed back in.\n- Everything else coming from outside is refused.`,
      `## Please be careful`,
      `The order of the rules matters. The "allow" rules must come first and the "refuse everything else" rule must come last. If you refuse everything before allowing our office, we lock ourselves out of our own server, and I have no money to send somebody to the data centre.`,
      `## How I will judge it`,
      `My IT contact will read the script and tick off the checklist below.`,
    ],
    starter: "#!/bin/sh\n# iptables rules\n",
  }, [
    cfg("est", "Replies to existing connections are allowed (ESTABLISHED,RELATED).", "^\\s*iptables\\s+.*-A\\s+INPUT\\s+.*(ESTABLISHED|RELATED).*-j\\s+ACCEPT"),
    cfg("http", "Port 80 is open for everyone.", "^\\s*iptables\\s+.*-A\\s+INPUT\\s+.*--dport\\s+80\\b.*-j\\s+ACCEPT"),
    cfg("https", "Port 443 is open for everyone.", "^\\s*iptables\\s+.*-A\\s+INPUT\\s+.*--dport\\s+443\\b.*-j\\s+ACCEPT"),
    cfg("ssh", `SSH (${sp}) is allowed only from ${office}.`, `^\\s*iptables\\s+.*-A\\s+INPUT\\s+.*-s\\s+${q}(/32)?\\s+.*--dport\\s+${sp}\\b.*-j\\s+ACCEPT|^\\s*iptables\\s+.*-A\\s+INPUT\\s+.*--dport\\s+${sp}\\b.*-s\\s+${q}(/32)?\\s+.*-j\\s+ACCEPT`),
    cfg("nossh", `There is no rule that lets everybody reach port ${sp}.`, `^\\s*iptables\\s+.*-A\\s+INPUT\\s+(?!.*-s\\s)[^\\n]*--dport\\s+${sp}\\b[^\\n]*-j\\s+ACCEPT`, "im"),
    cfg("drop", "Everything else is dropped (policy INPUT DROP, or a final -A INPUT -j DROP).", "^\\s*iptables\\s+(-P\\s+INPUT\\s+DROP|.*-A\\s+INPUT\\s+-j\\s+DROP)\\s*$"),
  ].map((x) => (x.id === "nossh" ? { ...x, not: true } : x)));
}
function cyHeaders(r) {
  const c = who(r), age = 31536000;
  return configJob({ file: "security.conf", title: "Security headers for the website", params: { age }, coins: 80, rep: 18, client: { ...c, biz: pick(r, DEV_BIZ) },
    brief: [
      `Hello, ${c.name}, ${c.role}. I ran our website through a free online security scanner and it gave us the grade F with a long red message: "missing security headers". I do not know what that means, but a customer could see that grade, and I am embarrassed. I was told that these headers are small instructions that our server sends to visitors' browsers and that they protect the visitors.`,
      `## What I want`,
      `The settings (in our Nginx web server) that add the standard protections, so that the scanner gives us a good grade.`,
      `## The protections I was told about`,
      `- Force secure connections (HTTPS) for a long time: browsers should remember it for at least ${age} seconds, which is one year.\n- Do not let browsers guess what a file is. Our files should be treated only as what we say they are.\n- Do not let other websites show our pages inside their frames, so nobody can disguise our site.\n- Tell browsers that scripts may only be loaded from our own site and nowhere else.\n- Stop the server from telling everybody which version of Nginx we use. Hackers love that information.\n- At least one of these headers should also be sent on error pages, not only on normal pages.`,
      `## How it should be written`,
      `The protections are written as "add_header" lines, each ending with a semicolon. The exact values are described in the checklist below.`,
      `## How I will judge it`,
      `My IT contact will read the file and tick off the checklist below.`,
    ],
    starter: "# nginx security settings\n",
  }, [
    cfg("hsts", `Strict-Transport-Security with a max-age of at least ${age} seconds (one year).`, "^\\s*add_header\\s+Strict-Transport-Security\\s+\"?max-age=(3[1-9]\\d{6}|[4-9]\\d{7}|\\d{9,})\\b"),
    cfg("nosniff", "X-Content-Type-Options is nosniff.", "^\\s*add_header\\s+X-Content-Type-Options\\s+\"?nosniff\"?"),
    cfg("frame", "X-Frame-Options is DENY or SAMEORIGIN.", "^\\s*add_header\\s+X-Frame-Options\\s+\"?(DENY|SAMEORIGIN)\"?"),
    cfg("csp", "Content-Security-Policy has default-src 'self'.", "^\\s*add_header\\s+Content-Security-Policy\\s+\"[^\"]*default-src\\s+'self'"),
    cfg("tokens", "server_tokens off hides the version.", "^\\s*server_tokens\\s+off\\s*;"),
    cfg("always", "At least one header uses the word 'always' so it is also sent with error pages.", "^\\s*add_header\\s+[^;]*\\balways\\s*;"),
  ]);
}

// ---------------------------------------------------------------- registry
const TEMPLATES = {
  Web: [webLanding, webFilter, webForm],
  Backend: [backendTotal, backendLimiter, backendSignup],
  Mobile: [mobileFormat, mobilePhone, mobileQueue],
  Data: [sqlCustomers, sqlRevenue, sqlTop],
  "Artificial Intelligence": [aiMetrics, aiScale, aiText],
  "DevOps & Cloud": [devDocker, devNginx, devCi],
  Cybersecurity: [cySsh, cyFirewall, cyHeaders],
};

export const jobFields = () => Object.keys(TEMPLATES);

export function buildJob(field, seed, tpl) {
  const list = TEMPLATES[field];
  if (!list) return null;
  const r = rng(seed);
  const j = list[tpl % list.length](r);
  return { ...j, field, seed, tpl: tpl % list.length };
}

// What the job board shows before the job is accepted
export function offerOf(field, seed, tpl) {
  const j = buildJob(field, seed, tpl);
  if (!j) return null;
  return { seed, tpl: j.tpl, title: j.title, client: j.client, kind: j.kind, reqs: j.reqs.length, reward: j.reward, intro: j.brief[0] };
}

export function configCheck(text, check) {
  let hit = false;
  try { hit = new RegExp(check.re, check.flags || "im").test(text); } catch { hit = false; }
  return check.not ? !hit : hit;
}

// reward for a finished job: paid in full from PASS_RATE up, with a bonus for a perfect delivery
export function payout(job, passed, total) {
  const rate = total ? passed / total : 0;
  if (rate < PASS_RATE) return { coins: 0, rep: -2 };
  const k = rate === 1 ? 1.2 : rate;
  return { coins: Math.round(job.reward.coins * k), rep: Math.round(job.reward.rep * (rate === 1 ? 1 : rate * 0.8)) };
}

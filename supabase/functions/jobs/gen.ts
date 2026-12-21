// @ts-nocheck
// Freelance client jobs. Pure and deterministic: the same field + seed + template always gives the same job.
// Runs in the browser (to show the job and run the checks) and, as a copy, in the "jobs" edge function.
// Kinds: html (page graded in a sandbox), js (functions graded by tests), sql (query graded against a reference), config (text graded by patterns).

export const WEEKLY_LIMIT = 3;
export const OFFER_SLOTS = 5;
export const PASS_RATE = 0.6;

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
      `Hi! I'm ${c.name}, ${c.role} of ${biz}, ${what}. Right now our customers only find us through word of mouth and we do not have a website at all. I'd like one simple page that explains what we do and lets people book.`,
      `The page is one HTML file: your HTML, your CSS inside <style> and, where needed, your JavaScript inside <script>. No external libraries. It will mostly be opened on phones, so please test the narrow screen too. Pick any colours you like, I only care that it looks clean and the text is readable.`,
      `The page needs a top navigation, a big welcome area, three plans for our ${thing} service with prices (use $${prices.join(", $")}) and a short contact form. The exact checklist is below. I will check each point by opening the page, so please follow the wording.`,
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
      `Hello, ${c.name} here, ${c.role} of a small online clothing shop. Our product page is a long list and customers get lost in it. I need a page where they can narrow the list by category with one click.`,
      `Please build one HTML file (HTML, CSS in <style>, JavaScript in <script>, no libraries). Do not fetch anything from a server: write the products directly into the page. Our current products are: ${list}.`,
      `Show every product as a card with its name and price. Above the cards put filter buttons. When a customer clicks a category only that category stays visible. Below the buttons a small line tells how many products are on screen right now. Use the checklist below, I will test it point by point.`,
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
      `Hi, I'm ${c.name}, ${c.role} at ${biz}. People currently book by phone and we lose a lot of them. I'd like a booking form on our site. It will be one HTML file with its own CSS and JavaScript, no libraries, and nothing is sent to a server for now. I only need the form to behave correctly in the browser.`,
      `The form asks for a name, an email and a date. When something is wrong, a short message must tell the customer exactly what. When everything is fine, the customer sees a friendly confirmation with their name. I wrote the exact texts below, please use them word for word because my assistant will compare them.`,
      `Please also think about empty fields (they must not be accepted) and about the page not reloading when the form is sent. You can style it however you like.`,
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
      `Hello, ${c.name} (${c.role}). Our checkout API calculates the order total in three different places and they give different numbers. I want one clean function that everybody uses.`,
      `Write a function called calcTotal(items, coupon). "items" is an array of objects like { price: 19.99, qty: 2 } and "coupon" is a string (it can be empty). It returns an object with exactly these number fields: subtotal, discount, shipping, tax and total.`,
      `The rules are in the checklist below. Round every money value to 2 decimals. No libraries, no console output needed, just the function. You can test it in your own head or with console.log while you work.`,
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
      `Hi, I'm ${c.name}, ${c.role}. Someone is hammering our login endpoint and we want to stop users from sending too many requests. A full solution with Redis is too much for now. I need the logic as a plain function that I can plug in later.`,
      `Write createLimiter(max, windowSeconds). It returns a function allow(userId, nowSeconds). Time is given to you as a number, so you do not need Date. Use fixed windows: window number = Math.floor(now / windowSeconds). In each window a user can make at most "max" requests.`,
      `Keep the counters in memory (an object or a Map). Please do not use any libraries.`,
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
      `Hi, ${c.name} here (${c.role}). Our signup endpoint saves whatever it receives and we already have users with emails like "hello" and ages of -5. I need a validation function that the endpoint will call before it touches the database.`,
      `Write validateSignup(body). "body" is an object with the fields email, password, username and age. The function returns an object { valid, errors }. "valid" is true or false. "errors" is an object where each wrong field is a key and the value is a short message, for example { email: "Invalid email" }. When everything is correct, errors is an empty object.`,
      `The rules for each field are in the checklist. A missing field counts as wrong. The function must never throw an error, even if a field has a strange type.`,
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
      `Hi, ${c.name} (${c.role}). We build a mobile shopping app and every screen formats prices and times its own way, so the same product shows three different texts. I'd like two small helper functions for the whole app.`,
      `1) formatPrice(cents): the backend sends prices as whole numbers of cents. Show them with the ${sym} sign, 2 decimals and thousands separated by commas. 2) timeAgo(seconds): the number of seconds since something happened, for the "posted ... ago" labels.`,
      `Use plain JavaScript only. Look at the examples in the checklist carefully, the border values (like exactly ${J} seconds or exactly one hour) are where my last developer made mistakes.`,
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
      `Hello, I'm ${c.name}, ${c.role} of a small mobile app that signs users in with their phone number. Our login screen has three tiny pieces of logic and each one has bugs.`,
      `Write three plain JavaScript functions: maskPhone(text) shows a phone number on screen without revealing it. isValidOtp(code) checks the ${L}-digit code the user typed. canResend(lastSentSeconds, nowSeconds) decides whether the "Send again" button may be enabled.`,
      `Details and examples are in the checklist. Mind the traps: the OTP must be a string of digits only (letters and spaces are not allowed), and the phone input may contain brackets, spaces and dashes.`,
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
      `Hi, ${c.name} (${c.role}). In our mobile chat app people write messages in the metro where the signal disappears. Today those messages are lost. We need a queue that holds them until the connection is back.`,
      `Write createQueue(). It returns an object with add(item), size() and async flush(send). "send" is a function given by the app that sends one item to the server and returns a promise: it rejects when the network is down.`,
      `The order of the messages must never change, and no message may be lost or sent twice. The checklist describes what happens when a send fails in the middle of the queue. No libraries please.`,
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
      `Hello, ${c.name} (${c.role}). We trained a spam filter and now I have to explain to my team how good it is. Accuracy alone is misleading because only a few messages are spam, so I want the standard metrics.`,
      `Write precisionRecall(actual, predicted). Both arguments are arrays of 0 and 1 of the same length (1 means spam). It returns { precision, recall, f1 }. Work with spam (1) as the positive class.`,
      `Be careful about empty cases where a division by zero would give NaN. Rounded numbers are fine for our reports. Plain JavaScript only.`,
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
      `Hi, I'm ${c.name}, ${c.role}. Our data scientists feed raw numbers (area, rooms, age of the building) into a model and the big numbers drown the small ones. Before training, every column must be scaled. We need two functions for our JavaScript pipeline.`,
      `minMax(values) scales every number to the range from 0 to 1. zScore(values) shifts and scales them so the mean becomes 0 and the standard deviation 1. Both take an array of numbers and return a new array of the same length (do not change the input array).`,
      `Round every result to 3 decimals. Watch the special cases in the checklist, our old code crashed on them.`,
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
      `Hi, ${c.name} (${c.role}) here. We analyse thousands of product reviews and want to know which words customers use most. Before any model can read them, the text must be cleaned.`,
      `Write two functions in plain JavaScript. tokenize(text) turns a review into a clean list of words. topWords(text, n) uses tokenize and returns the n most common words with their counts.`,
      `Follow the checklist exactly, including the order of words with equal counts, because we compare your output with our reference list. Do not use any libraries.`,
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
      `Hello, ${c.name}, ${c.role}. I'm planning a local campaign in ${city} and I need to know who our customers there are and how active they are. I can't read the database myself, so please give me one SQL query.`,
      `Use the company database (tables customers, products, orders and order_items, you can see them in SQL Studio). I need every customer who lives in ${city}, with the number of orders they made. Cancelled orders do not count. A customer without any (valid) orders must still be in the list with 0.`,
      `Name the two columns "name" and "order_count" and sort the list so the most active customers come first. If two customers have the same number, sort them by name from A to Z.`,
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
      `Hi, ${c.name} (${c.role}) here. Every month I get a spreadsheet of sales by hand and it takes my assistant a whole afternoon. I want a query that gives the same numbers in a second.`,
      `Please show the revenue for each product category. Revenue means price × quantity of the sold items. Only orders with the status "paid" or "shipped" count, because pending and cancelled orders did not bring any money.`,
      `Return the columns "category" and "revenue" (revenue rounded to 2 decimals). Show only categories with a revenue of ${T} or more, and put the richest category first.`,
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
      `Hi, ${c.name} (${c.role}) here. Once a year we send a thank-you gift to our best customers, and this year I want to decide it with real numbers instead of guessing. Can you give me a query for that?`,
      `For every customer add up everything they bought: price × quantity of each item in their orders. Cancelled orders do not count, because that money never came to us. Round the sum to 2 decimals.`,
      `Show only customers who spent MORE than ${X} (exactly ${X} is not enough). Return the columns "name" and "total_spent", and put the biggest spender first.`,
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
      `Hi, ${c.name} (${c.role}). Our Node.js API runs on a developer's laptop and nowhere else. I want to package it in a Docker image so that it runs the same way everywhere. Please write the Dockerfile.`,
      `The app needs Node ${N}, uses npm, listens on port ${port} and starts with "node ${entry}". The image should be small (use the alpine variant), build quickly when only the source code changes (dependencies are installed before the source is copied), and must not run as the root user.`,
      `Write the Dockerfile text in the editor. I will check each line of the checklist, but the order of your instructions and your own extra lines are up to you.`,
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
      `Hello, ${c.name}, ${c.role}. Our app listens on port ${port} on the server, but customers should open it at http://${domain}. We use Nginx for that. I need the configuration block.`,
      `Write one "server" block for Nginx. It listens on port 80 for the domain ${domain} and passes every request to the app running on the same machine. Large uploads are common, so we allow bodies up to ${M} MB. We also want compression on and a header that stops other sites from putting ours in a frame.`,
      `The full list is below. Write it exactly like a real nginx.conf piece (directives end with a semicolon).`,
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
      `Hi, ${c.name} (${c.role}) here. Last week somebody pushed a broken build to our "${br}" branch and we found out from customers. I want GitHub Actions to run our tests and the build automatically after every push.`,
      `Write the workflow file (YAML). It starts when someone pushes to the "${br}" branch and also on every pull request. It runs on the latest Ubuntu, gets the code, installs Node ${N}, installs the dependencies with "npm ci", runs the tests with "npm test" and then the build with "npm run build".`,
      `Use real GitHub Actions names (actions/checkout, actions/setup-node). Indentation matters in YAML, so be careful with it.`,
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
      `Hello, ${c.name}, ${c.role}. Our logs show thousands of failed SSH logins every day from all over the world. Nothing has happened yet, but I don't want to wait for it. I need the SSH server (sshd_config) locked down.`,
      `Write the lines of /etc/ssh/sshd_config. The server must not accept root logins, must not accept passwords at all (only keys), must listen on port ${port} instead of 22, allow only the user "${user}", and drop a connection after ${T} wrong tries. X11 forwarding is not needed and must be off.`,
      `One directive per line, in the usual "Name value" form. Lines starting with # are comments and do not count.`,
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
      `Hi, ${c.name} (${c.role}). We rent a new Linux server for our website and at the moment every port is open to the whole internet. I want a firewall script with iptables rules.`,
      `Plan: people may open our website (ports 80 and 443). SSH (port ${sp}) must only be reachable from our office address ${office}, nobody else. Answers to connections the server itself started must still work. Everything else coming in is thrown away.`,
      `Write the iptables commands, one per line. Keep the order sensible: allow rules first and the "drop everything else" policy at the end, so you do not lock yourself out.`,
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
      `Hello, ${c.name}, ${c.role}. A security scanner gave our website a grade F and told us "missing security headers". I want to fix this quickly in our Nginx configuration.`,
      `Write the Nginx directives that add the usual protections: force HTTPS for a long time (HSTS, at least ${age} seconds), stop browsers from guessing file types, forbid putting our site in frames, limit where scripts can be loaded from, and stop Nginx from telling the world which version it runs.`,
      `Use add_header lines ending with a semicolon. The exact header values are described in the checklist.`,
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

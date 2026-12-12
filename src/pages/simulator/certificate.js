// The simulator certificate, in the same visual family as the DevUp course certificates.
// Drawn on a canvas (names in any alphabet print correctly) and saved as an A4 PDF.
import "@fontsource/fraunces/400-italic.css";
import "@fontsource/fraunces/500.css";

const W = 1684;
const H = 1190;
const MID = W / 2;
const NAVY = "#0f1b4a";
const BLUE = "#1a4fd6";
const BRIGHT = "#2f6cf0";
const GREY = "#4f5b78";
const SERIF = "Fraunces, Georgia, serif";
const SANS = "Inter, 'Segoe UI', Arial, sans-serif";

// DevUp mark (244x248) and wordmark (514x242), the same shapes as on the course certificates
const ICON = [
  ["M15 10 L11 14 L12 139 L114 85 L99 68 L101 62 L160 55 L173 55 L175 57 L167 130 L161 130 L143 113 L92 165 L92 238 L134 238 L153 235 L178 225 L197 212 L211 197 L225 172 L233 138 L233 110 L229 88 L217 60 L207 46 L184 26 L169 18 L139 10Z", "#132039"],
  ["M73 129 L11 161 L11 238 L72 238 L75 235 L75 131Z", "#0b72f5"],
];
const WORD = [
  ["M205 112L230 188L268 189L295 112L262 113L251 166L249 165L238 113ZM137 118L126 131L122 145L122 160L124 168L128 175L138 185L155 191L176 191L192 187L193 167L179 172L165 172L159 170L153 164L154 161L201 160L201 143L199 134L191 120L183 114L171 110L155 110L143 114ZM152 142L153 137L160 129L166 129L172 135L172 144L154 144ZM11 80L10 188L66 189L81 185L94 177L105 164L109 156L112 143L111 115L103 98L92 88L78 82L67 80ZM44 105L58 105L67 109L74 116L78 125L78 143L74 152L67 160L58 164L44 164L42 162L42 107Z", "#132039"],
  ["M487 112L481 110L466 110L460 112L451 120L449 119L448 112L416 113L417 225L449 224L450 181L456 187L464 191L477 191L489 185L499 173L503 162L504 153L503 134L498 122ZM457 133L465 134L470 139L472 145L472 154L470 161L462 168L456 168L453 166L448 157L449 141ZM383 10L380 11L349 51L366 52L368 54L368 143L366 151L360 158L352 161L342 160L335 154L332 149L331 78L302 78L302 145L304 157L308 166L317 177L326 184L339 189L360 189L374 183L385 174L390 167L395 155L396 54L398 52L415 51Z", "#0b72f5"],
];
const PROGRAM = { Web: "Web Development", Backend: "Backend Development", Data: "Data Analytics", Mobile: "Mobile Development" };

function text(g, value, x, y, { size, font = SANS, weight = 400, style = "", color = NAVY, space = 0, max = 1360, align = "center" }) {
  g.font = `${style} ${weight} ${size}px ${font}`;
  g.fillStyle = color;
  g.textAlign = align;
  g.letterSpacing = `${space}px`;
  // letter spacing also adds room after the last letter
  g.fillText(value, align === "center" ? x + space / 2 : x, y, max);
  g.letterSpacing = "0px";
}


function shapes(g, list, x, y, scale) {
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  for (const [d, color] of list) {
    g.fillStyle = color;
    g.fill(new Path2D(d), "evenodd");
  }
  g.restore();
}

function wave(g, path, alpha) {
  g.globalAlpha = alpha;
  g.fillStyle = BRIGHT;
  g.fill(new Path2D(path));
  g.globalAlpha = 1;
}

// Background: soft blue waves in the top-right and bottom-left corners, double frame
function paper(g) {
  g.fillStyle = "#fff";
  g.fillRect(0, 0, W, H);
  wave(g, "M1684 0H1030C1190 90 1360 70 1490 170C1590 250 1640 380 1684 520Z", 0.13);
  wave(g, "M1684 0H1300C1400 75 1500 90 1570 180C1630 255 1660 330 1684 420Z", 0.14);
  wave(g, "M0 1190H660C490 1100 320 1120 195 1025C95 950 45 820 0 680Z", 0.13);
  wave(g, "M0 1190H390C285 1115 190 1100 115 1010C55 935 25 860 0 770Z", 0.14);
  wave(g, "M0 0H250C160 30 70 80 0 190Z", 0.06);
  wave(g, "M1684 1190H1420C1530 1155 1620 1100 1684 990Z", 0.06);
  g.strokeStyle = BLUE;
  g.lineWidth = 5;
  g.strokeRect(26, 26, W - 52, H - 52);
  g.strokeStyle = "#5d8df0";
  g.lineWidth = 1.5;
  g.strokeRect(40, 40, W - 80, H - 80);
}

function brand(g) {
  const icon = 92 / 248;
  const word = 0.44;
  const x = MID - (244 * icon + 44 + 505 * word) / 2;
  shapes(g, ICON, x, 82, icon);
  g.fillStyle = "#c9d6ea";
  g.fillRect(x + 244 * icon + 22, 88, 2, 82);
  shapes(g, WORD, x + 244 * icon + 44, 77, word);
  text(g, "SIMULATOR", MID, 208, { size: 17, weight: 700, color: BLUE, space: 12 });
}

// "Server verified" stamp between the date and the signature
function stamp(g, x, y) {
  g.strokeStyle = BLUE;
  g.fillStyle = "#fff";
  g.lineWidth = 3;
  g.beginPath();
  g.arc(x, y, 70, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.lineWidth = 1.5;
  g.setLineDash([3, 6]);
  g.beginPath();
  g.arc(x, y, 60, 0, Math.PI * 2);
  g.stroke();
  g.setLineDash([]);
  g.lineWidth = 7;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.beginPath();
  g.moveTo(x - 20, y - 14);
  g.lineTo(x - 5, y + 1);
  g.lineTo(x + 23, y - 28);
  g.stroke();
  text(g, "SERVER", x, y + 25, { size: 13, weight: 700, color: BLUE, space: 2.5 });
  text(g, "VERIFIED", x, y + 43, { size: 13, weight: 700, color: BLUE, space: 2.5 });
}

export async function drawCertificate(c, company) {
  // the canvas cannot wait for web fonts by itself
  await Promise.all(
    [`500 40px Fraunces`, `italic 400 40px Fraunces`].map((f) => document.fonts.load(f, `${c.name} DevUp Academy`).catch(() => null)),
  );
  const canvas = document.createElement("canvas");
  canvas.width = W * 1.5;
  canvas.height = H * 1.5;
  const g = canvas.getContext("2d");
  g.scale(1.5, 1.5);
  paper(g);
  brand(g);

  text(g, "CERTIFICATE OF WORK EXPERIENCE", MID, 290, { size: 30, weight: 700, color: BLUE, space: 9 });
  g.fillStyle = "#8fb0f2";
  g.fillRect(140, 279, 290, 2);
  g.fillRect(W - 430, 279, 290, 2);

  text(g, "This is proudly presented to", MID, 370, { size: 30, color: GREY });
  text(g, c.name, MID, 478, { size: 100, font: SERIF, weight: 500, color: NAVY, max: 1300 });
  text(g, `for completing ${c.solved} work tasks in`, MID, 552, { size: 28, color: GREY });
  text(g, PROGRAM[c.field] || c.field, MID, 624, { size: 60, weight: 600, color: NAVY });
  text(g, `as a member of ${company}, a simulated company environment.`, MID, 682, { size: 27, color: GREY });

  const stats = [
    [String(c.solved), "TASKS VERIFIED"],
    [`${c.rate}%`, "ON TIME"],
    [c.rank, "LEVEL"],
    ...(c.review ? [[`${c.review}/10`, "CODE REVIEW"]] : []),
  ];
  const cell = 236;
  const gap = 20;
  const left = MID - (stats.length * cell + (stats.length - 1) * gap) / 2;
  stats.forEach(([value, label], i) => {
    const x = left + i * (cell + gap);
    g.beginPath();
    g.roundRect(x, 728, cell, 112, 16);
    g.fillStyle = "#f2f6fe";
    g.fill();
    g.strokeStyle = "#d3e0fb";
    g.lineWidth = 1.5;
    g.stroke();
    text(g, value, x + cell / 2, 780, { size: 40, font: SERIF, weight: 500, color: NAVY, max: cell - 24 });
    text(g, label, x + cell / 2, 815, { size: 14, weight: 700, color: BLUE, space: 2.5, max: cell - 16 });
  });

  const date = new Date(c.date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  text(g, "ISSUED", 140, 970, { size: 19, weight: 700, color: BLUE, space: 4, align: "left" });
  text(g, date, 140, 1015, { size: 34, weight: 600, color: NAVY, align: "left" });
  text(g, `ID: ${c.code}`, 140, 1058, { size: 18, color: GREY, align: "left" });

  stamp(g, MID, 985);

  text(g, "DevUp Academy", W - 370, 1004, { size: 54, font: SERIF, style: "italic", color: "#1d3a8a" });
  g.fillStyle = BLUE;
  g.fillRect(W - 600, 1020, 460, 2);
  text(g, "AUTHORIZED SIGNATURE", W - 370, 1057, { size: 18, weight: 700, color: BLUE, space: 4 });

  text(g, "A training record from a simulator. It does not confirm employment at a real company.", MID, 1120, { size: 17, color: GREY });
  return canvas;
}

export async function certificatePdf(c, company) {
  const [{ jsPDF }, canvas] = await Promise.all([import("jspdf"), drawCertificate(c, company)]);
  const pdf = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4", compress: true });
  pdf.addImage(canvas.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, pdf.internal.pageSize.getWidth(), pdf.internal.pageSize.getHeight());
  pdf.save("DevUp - Simulator certificate.pdf");
}

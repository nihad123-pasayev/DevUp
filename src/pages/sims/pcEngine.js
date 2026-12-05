// PC Builder engine: parts catalog, power-on simulation, goal checks.

// ---- Default parts catalog (a step can replace it with step.catalog) ----
export const PC_CATALOG = {
  cpu: [
    { id: "i3-12100f", name: "Intel Core i3-12100F", socket: "LGA1700", cores: 4, tdp: 58, igpu: false, cooler: true, price: 85 },
    { id: "i5-12400", name: "Intel Core i5-12400", socket: "LGA1700", cores: 6, tdp: 65, igpu: true, cooler: true, price: 150 },
    { id: "i7-13700k", name: "Intel Core i7-13700K", socket: "LGA1700", cores: 16, tdp: 253, igpu: true, cooler: false, price: 360 },
    { id: "r5-5600", name: "AMD Ryzen 5 5600", socket: "AM4", cores: 6, tdp: 65, igpu: false, cooler: true, price: 110 },
    { id: "r5-7600", name: "AMD Ryzen 5 7600", socket: "AM5", cores: 6, tdp: 65, igpu: true, cooler: true, price: 200 },
    { id: "r9-7950x", name: "AMD Ryzen 9 7950X", socket: "AM5", cores: 16, tdp: 170, igpu: true, cooler: false, price: 550 },
  ],
  motherboard: [
    { id: "h610m-d4", name: "H610M (mATX, DDR4)", socket: "LGA1700", ram: "DDR4", form: "mATX", m2: 1, price: 85 },
    { id: "b760-d5", name: "B760 (ATX, DDR5)", socket: "LGA1700", ram: "DDR5", form: "ATX", m2: 2, price: 150 },
    { id: "b550m", name: "B550M (mATX, DDR4)", socket: "AM4", ram: "DDR4", form: "mATX", m2: 2, price: 100 },
    { id: "a620i", name: "A620I (Mini-ITX, DDR5)", socket: "AM5", ram: "DDR5", form: "ITX", m2: 1, price: 140 },
    { id: "b650", name: "B650 (ATX, DDR5)", socket: "AM5", ram: "DDR5", form: "ATX", m2: 2, price: 170 },
  ],
  ram: [
    { id: "d4-8", name: "8 GB DDR4-3200 (1x8)", type: "DDR4", gb: 8, price: 20 },
    { id: "d4-16", name: "16 GB DDR4-3200 (2x8)", type: "DDR4", gb: 16, price: 38 },
    { id: "d4-32", name: "32 GB DDR4-3600 (2x16)", type: "DDR4", gb: 32, price: 70 },
    { id: "d5-16", name: "16 GB DDR5-5600 (2x8)", type: "DDR5", gb: 16, price: 55 },
    { id: "d5-32", name: "32 GB DDR5-6000 (2x16)", type: "DDR5", gb: 32, price: 95 },
    { id: "d5-64", name: "64 GB DDR5-6000 (2x32)", type: "DDR5", gb: 64, price: 190 },
  ],
  gpu: [
    { id: "gt1030", name: "GT 1030 2 GB", vram: 2, tdp: 30, len: 170, price: 75 },
    { id: "rx6600", name: "RX 6600 8 GB", vram: 8, tdp: 132, len: 240, price: 200 },
    { id: "rtx4060", name: "RTX 4060 8 GB", vram: 8, tdp: 115, len: 250, price: 300 },
    { id: "rtx4070s", name: "RTX 4070 Super 12 GB", vram: 12, tdp: 220, len: 300, price: 600 },
    { id: "rtx4090", name: "RTX 4090 24 GB", vram: 24, tdp: 450, len: 340, price: 1700 },
  ],
  storage: [
    { id: "hdd1", name: "1 TB HDD 7200 rpm", kind: "HDD", gb: 1000, price: 40 },
    { id: "sata500", name: "500 GB SATA SSD", kind: "SATA", gb: 500, price: 35 },
    { id: "nvme1", name: "1 TB NVMe SSD", kind: "NVMe", gb: 1000, price: 60 },
    { id: "nvme2", name: "2 TB NVMe SSD", kind: "NVMe", gb: 2000, price: 110 },
  ],
  psu: [
    { id: "psu400", name: "400 W PSU (80+ White)", watts: 400, price: 35 },
    { id: "psu550", name: "550 W PSU (80+ Bronze)", watts: 550, price: 55 },
    { id: "psu750", name: "750 W PSU (80+ Gold)", watts: 750, price: 95 },
    { id: "psu1000", name: "1000 W PSU (80+ Gold)", watts: 1000, price: 160 },
  ],
  cooler: [
    { id: "tower", name: "Tower air cooler (180 W)", cap: 180, sockets: ["LGA1700", "AM4", "AM5"], price: 35 },
    { id: "aio360", name: "360 mm liquid cooler (300 W)", cap: 300, sockets: ["LGA1700", "AM4", "AM5"], price: 120 },
    { id: "lowam4", name: "Low-profile cooler AM4 only (95 W)", cap: 95, sockets: ["AM4"], price: 25 },
  ],
  case: [
    { id: "itxbox", name: "Mini-ITX case (GPU up to 200 mm)", forms: ["ITX"], gpuMax: 200, price: 70 },
    { id: "matx", name: "mATX tower (GPU up to 280 mm)", forms: ["mATX", "ITX"], gpuMax: 280, price: 55 },
    { id: "atx", name: "ATX mid tower (GPU up to 360 mm)", forms: ["ATX", "mATX", "ITX"], gpuMax: 360, price: 80 },
  ],
};

export const SLOTS = [
  ["cpu", "CPU"],
  ["motherboard", "Motherboard"],
  ["ram", "RAM"],
  ["gpu", "Graphics card"],
  ["storage", "Storage"],
  ["psu", "Power supply"],
  ["cooler", "CPU cooler"],
  ["case", "Case"],
];

export function specLine(cat, p) {
  switch (cat) {
    case "cpu": return `${p.socket} · ${p.cores} cores · ${p.tdp} W · ${p.igpu ? "has iGPU" : "no iGPU"} · ${p.cooler ? "box cooler" : "no cooler"}`;
    case "motherboard": return `${p.socket} · ${p.ram} · ${p.form} · ${p.m2}x M.2`;
    case "ram": return `${p.type} · ${p.gb} GB`;
    case "gpu": return `${p.vram} GB VRAM · ${p.tdp} W · ${p.len} mm`;
    case "storage": return `${p.kind} · ${p.gb >= 1000 ? p.gb / 1000 + " TB" : p.gb + " GB"}`;
    case "psu": return `${p.watts} W`;
    case "cooler": return `${p.cap} W · ${p.sockets.join("/")}`;
    case "case": return `${p.forms.join("/")} · GPU ≤ ${p.gpuMax} mm`;
    default: return "";
  }
}

function resolve(catalog, build) {
  const out = {};
  for (const [cat] of SLOTS) {
    const id = build?.[cat];
    out[cat] = id ? (catalog[cat] || []).find((p) => p.id === id) || null : null;
  }
  return out;
}

export function pcTotals(catalog, build) {
  const b = resolve(catalog, build);
  let price = 0;
  for (const k in b) if (b[k]) price += b[k].price;
  const watts = 60 + (b.cpu?.tdp || 0) + (b.gpu?.tdp || 0);
  return { price, watts };
}

// ---- Cables ----
export const PLUGS = [
  { id: "atx24", name: "24-pin ATX (PSU)", shape: "atx24" },
  { id: "eps8", name: "8-pin EPS / CPU (PSU)", shape: "pin8" },
  { id: "pcie8", name: "8-pin PCIe (PSU)", shape: "pin8" },
  { id: "sata_pwr", name: "SATA power (PSU)", shape: "satap" },
  { id: "sata_data", name: "SATA data cable", shape: "satad" },
  { id: "front_panel", name: "Front panel (case buttons)", shape: "fp" },
  { id: "cpu_fan", name: "CPU cooler fan (4-pin)", shape: "fan" },
];
export function sockets(catalog, build) {
  const b = resolve(catalog, build);
  const out = [
    { id: "mb24", name: "Motherboard: 24-pin ATX", shape: "atx24" },
    { id: "cpu_pwr", name: "Motherboard: CPU power (top left)", shape: "pin8" },
    { id: "f_panel", name: "Motherboard: F_PANEL header", shape: "fp" },
    { id: "usb_hdr", name: "Motherboard: USB 2.0 header", shape: "usb" },
    { id: "cpu_fan", name: "Motherboard: CPU_FAN header", shape: "fan" },
    { id: "sys_fan", name: "Motherboard: SYS_FAN header", shape: "fan" },
  ];
  if (b.gpu && b.gpu.tdp > 75) out.push({ id: "gpu_pwr", name: "Graphics card: power socket", shape: "pin8" });
  if (b.storage && b.storage.kind !== "NVMe") {
    out.push({ id: "drv_pwr", name: "Drive: power socket", shape: "satap" });
    out.push({ id: "drv_data", name: "Drive: data socket", shape: "satad" });
  }
  return out;
}
export function plugFits(plugId, socket) {
  const p = PLUGS.find((x) => x.id === plugId);
  return !!p && !!socket && p.shape === socket.shape;
}
function cableFault(b, c) {
  const has = (plug, sock) => c[plug] === sock;
  if (!has("front_panel", "f_panel")) return ["You press the power button.", "Nothing happens. The case button is not connected to the board."];
  if (!has("atx24", "mb24")) return ["You press the power button.", "Nothing happens. The motherboard gets no main power."];
  if (has("eps8", "gpu_pwr") || has("pcie8", "cpu_pwr")) return ["Click! The PC switches off at once.", "An 8-pin cable is in the wrong socket. CPU (EPS) and PCIe cables look alike but are wired differently."];
  if (!has("eps8", "cpu_pwr")) return ["Fans spin up...", "The CPU debug LED stays red. No picture, no beeps.", "The CPU itself gets no power."];
  return null;
}

// Simulates pressing the power button. Returns { ok, lines, fault }.
export function powerOn(catalog, build, cables) {
  const b = resolve(catalog, build);
  const { watts } = pcTotals(catalog, build);
  const L = [];
  if (!b.psu) return { ok: false, fault: "psu", lines: ["You press the power button.", "Nothing happens. No fans, no lights."] };
  if (!b.motherboard) return { ok: false, fault: "board", lines: ["The PSU clicks, but there is no board to power."] };
  if (!b.case) return { ok: false, fault: "case", lines: ["The parts are lying on the desk. Put them in a case first."] };
  if (!b.case.forms.includes(b.motherboard.form))
    return { ok: false, fault: "case", lines: [`The ${b.motherboard.form} board does not fit the screw holes of this case.`] };
  if (b.gpu && b.gpu.len > b.case.gpuMax)
    return { ok: false, fault: "case", lines: [`The graphics card is ${b.gpu.len} mm long and hits the front of the case.`] };
  if (!b.cpu) return { ok: false, fault: "cpu", lines: ["Fans spin. The CPU debug LED stays red. No CPU installed."] };
  if (b.cpu.socket !== b.motherboard.socket)
    return { ok: false, fault: "cpu", lines: [`The ${b.cpu.socket} CPU does not fit the ${b.motherboard.socket} socket.`, "You can't close the socket lever."] };
  if (cables) {
    const f = cableFault(b, cables);
    if (f) return { ok: false, fault: "cable", lines: f };
  }
  L.push("Fans spin up...");
  if (watts > b.psu.watts * 0.9)
    return { ok: false, fault: "psu", lines: [...L, `Under load the PC switches off. It needs about ${watts} W.`, "The power supply protection tripped."] };
  if (!b.ram) return { ok: false, fault: "ram", lines: [...L, "BEEP BEEP BEEP (repeating). The DRAM debug LED is on."] };
  if (b.ram.type !== b.motherboard.ram)
    return { ok: false, fault: "ram", lines: [...L, `The ${b.ram.type} sticks do not fit the ${b.motherboard.ram} slots (the notch is in a different place).`] };
  const cooler = b.cooler;
  if (!cooler && !b.cpu.cooler)
    return { ok: false, fault: "cooler", lines: [...L, "CPU temperature: 98 °C... 105 °C", "Thermal shutdown. This CPU ships without a cooler."] };
  if (cooler && !cooler.sockets.includes(b.cpu.socket))
    return { ok: false, fault: "cooler", lines: [...L, `The cooler bracket does not fit ${b.cpu.socket}. The cooler can't be mounted.`] };
  const cap = cooler ? cooler.cap : 95;
  if (b.cpu.tdp > cap)
    return { ok: false, fault: "cooler", lines: [...L, `Under load the CPU hits 100 °C and throttles. The cooler handles ${cap} W, the CPU pulls ${b.cpu.tdp} W.`] };
  if (cables && b.gpu && b.gpu.tdp > 75 && cables.pcie8 !== "gpu_pwr")
    return { ok: false, fault: "cable", lines: [...L, "No display. The power LED on the graphics card is red: the card needs its own power cable."] };
  if (cables && cables.cpu_fan !== "cpu_fan")
    return { ok: false, fault: "cable", lines: [...L, cables.cpu_fan === "sys_fan" ? "CPU Fan Error! Press F1 to continue." : "CPU Fan Error! The CPU fan is not spinning.", "The board watches only the CPU_FAN header for the cooler fan."] };
  if (!b.gpu && !b.cpu.igpu)
    return { ok: false, fault: "gpu", lines: [...L, "1 long beep, 3 short beeps.", "No display. This CPU has no integrated graphics, so it needs a graphics card."] };
  L.push("POST OK. Memory: " + b.ram.gb + " GB " + b.ram.type, "Display: " + (b.gpu ? b.gpu.name : "integrated graphics"));
  if (!b.storage) return { ok: false, fault: "storage", lines: [...L, "Reboot and select proper boot device", "or insert boot media."] };
  if (cables && b.storage.kind !== "NVMe" && (cables.sata_pwr !== "drv_pwr" || cables.sata_data !== "drv_data"))
    return { ok: false, fault: "cable", lines: [...L, "Reboot and select proper boot device", "or insert boot media.", "(The BIOS does not see the drive.)"] };
  L.push("Boot drive: " + b.storage.name, "Windows setup is starting. The PC works.");
  return { ok: true, lines: L };
}

export function evaluatePC(step, state) {
  const catalog = step.catalog || PC_CATALOG;
  const build = state?.build || {};
  const problems = [];
  const r = powerOn(catalog, build, step.cables ? state?.cables || step.startCables || {} : null);
  if (!state?.tested) problems.push("Press Power on to test the build first.");
  if (!r.ok) {
    problems.push("The PC does not boot yet. Read the power-on screen and fix the cause.");
    return problems;
  }
  const g = step.goal || {};
  const b = resolve(catalog, build);
  const { price } = pcTotals(catalog, build);
  if (g.budget && price > g.budget) problems.push(`The build costs $${price}. The budget is $${g.budget}.`);
  if (g.minCores && b.cpu.cores < g.minCores) problems.push(`CPU: ${b.cpu.cores} cores is too weak for this client's work.`);
  if (g.minRam && b.ram.gb < g.minRam) problems.push(`RAM: ${b.ram.gb} GB is not enough for what the client described.`);
  if (g.needGpu && !b.gpu) problems.push("This client needs a dedicated graphics card.");
  if (g.minVram && (!b.gpu || b.gpu.vram < g.minVram)) problems.push(b.gpu ? `Graphics card: ${b.gpu.vram} GB of video memory is not enough for this work.` : "Graphics card: this work needs a dedicated card with enough video memory.");
  if (g.storageKind && b.storage.kind !== g.storageKind) problems.push(`Storage: a ${b.storage.kind} drive is too slow for this kind of work.`);
  if (g.minStorage && b.storage.gb < g.minStorage) problems.push(`Storage: ${b.storage.gb >= 1000 ? b.storage.gb / 1000 + " TB" : b.storage.gb + " GB"} is too small for this client.`);
  if (g.form && b.motherboard.form !== g.form) problems.push("The size of the PC does not match the client's request.");
  if (g.socket && b.cpu.socket !== g.socket) problems.push("The client wants a different platform.");
  if (g.ramType && b.ram.type !== g.ramType) problems.push("The memory generation does not match the client's request.");
  if (g.keep) for (const [cat, id] of Object.entries(g.keep)) if (build[cat] !== id) problems.push("You replaced a part that was working. Only change what is broken.");
  if (g.maxChanges != null && step.start) {
    const changed = SLOTS.filter(([c]) => (step.start[c] || null) !== (build[c] || null)).length;
    if (changed > g.maxChanges) problems.push(`You changed ${changed} parts. A good technician fixes this with at most ${g.maxChanges}.`);
  }
  return [...new Set(problems)];
}


// DevBot: soft screen head and a blue hoodie. level adds details, mood changes the eyes.
import { useCosmetics } from "../../shop/cosmetics.js";

const EYE = "#6FF0D0";

function Eyes({ mood }) {
  if (mood === "stars")
    return [-23, 23].map((x) => (
      <path key={x} fill="#FFD25A" d={`M${x} 82 l4 9 10 1 -7.5 7 2 10 -8.5 -5 -8.5 5 2 -10 -7.5 -7 10 -1z`} />
    ));
  if (mood === "happy")
    return (
      <g fill="none" stroke={EYE} strokeWidth="6" strokeLinecap="round">
        <path d="M-35 100 Q-23 82 -11 100" />
        <path d="M11 100 Q23 82 35 100" />
      </g>
    );
  return (
    <g className="db-eyes">
      <circle cx="-23" cy="96" r="12" fill={EYE} />
      <circle cx="23" cy="96" r="12" fill={EYE} />
      <circle cx="-19" cy="92" r="4" fill="#fff" />
      <circle cx="27" cy="92" r="4" fill="#fff" />
    </g>
  );
}

function Glasses({ id }) {
  if (id === "glasses_dark")
    return (
      <g fill="#6cb2ff22" stroke="#FFD25A" strokeWidth="4">
        <circle cx="-23" cy="96" r="18" />
        <circle cx="23" cy="96" r="18" />
        <path d="M-5 94 Q0 89 5 94 M-41 94 L-55 90 M41 94 L55 90" fill="none" />
      </g>
    );
  if (id === "glasses_sun")
    return (
      <g fill="#05070d" stroke="#8da2c0" strokeWidth="3">
        <path d="M-45 84 H-5 Q-6 112 -25 112 Q-44 112 -45 84 Z" />
        <path d="M5 84 H45 Q44 112 25 112 Q6 112 5 84 Z" />
        <path d="M-5 87 H5 M-45 86 L-56 84 M45 86 L56 84" fill="none" />
        <path d="M-37 90 L-29 90 M13 90 L21 90" stroke="#fff" fill="none" />
      </g>
    );
  if (id === "glasses_visor")
    return (
      <g>
        <rect x="-52" y="82" width="104" height="27" rx="13" fill="#39f5e2" opacity="0.45" />
        <rect x="-52" y="82" width="104" height="27" rx="13" fill="none" stroke="#ff4fd8" strokeWidth="4" />
        <path d="M-40 90 H-12" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      </g>
    );
  return null;
}

function Phones({ id }) {
  if (!id) return null;
  const gamer = id === "phones_gamer";
  const shell = gamer ? "#12121a" : "#2b3a55";
  const light = gamer ? "#ff4fd8" : EYE;
  return (
    <g>
      <path d="M-70 94 C-70 22 70 22 70 94" fill="none" stroke={shell} strokeWidth="9" />
      <rect x="-81" y="78" width="22" height="46" rx="11" fill={shell} />
      <rect x="59" y="78" width="22" height="46" rx="11" fill={shell} />
      <rect x="-77" y="88" width="6" height="26" rx="3" fill={light} />
      <rect x="71" y="88" width="6" height="26" rx="3" fill={light} />
      {gamer && (
        <g>
          <path d="M-70 120 Q-68 146 -28 140" fill="none" stroke={shell} strokeWidth="5" strokeLinecap="round" />
          <circle cx="-26" cy="140" r="6" fill={light} />
        </g>
      )}
    </g>
  );
}

function Hat({ id }) {
  if (id === "hat_cap")
    return (
      <g>
        <path d="M-48 62 C-46 16 46 16 48 62 Q0 46 -48 62 Z" fill="#E5484D" />
        <path d="M14 52 Q52 46 76 62 Q50 68 40 60 Z" fill="#B4262B" />
        <circle cx="0" cy="28" r="6" fill="#B4262B" />
      </g>
    );
  if (id === "hat_grad")
    return (
      <g>
        <path d="M-34 44 V58 Q0 46 34 58 V44 Z" fill="#1b2440" />
        <path d="M0 22 L62 40 L0 58 L-62 40 Z" fill="#24324A" stroke="#8da2c0" strokeWidth="2" />
        <path d="M0 40 L48 44 V66" fill="none" stroke="#FFD25A" strokeWidth="3" />
        <circle cx="48" cy="68" r="5" fill="#FFD25A" />
      </g>
    );
  if (id === "hat_crown")
    return (
      <g>
        <path d="M-36 58 L-42 24 L-18 40 L0 20 L18 40 L42 24 L36 58 Q0 46 -36 58 Z" fill="#FFD25A" stroke="#E59A00" strokeWidth="3" strokeLinejoin="round" />
        <circle cx="0" cy="42" r="5" fill="#E5484D" />
        <circle cx="-22" cy="47" r="3.5" fill="#4fc3ff" />
        <circle cx="22" cy="47" r="3.5" fill="#4fc3ff" />
      </g>
    );
  return null;
}

// [body, sleeves, hood]
const HOODIES = {
  hoodie_red: ["#E5484D", "#C13338", "#A8272C"],
  hoodie_green: ["#2FA84F", "#23863E", "#1B6B31"],
  hoodie_purple: ["#8E4EC6", "#713AA3", "#5C2E86"],
  hoodie_black: ["#2A2F3A", "#1D212A", "#12151C"],
};

// whole looks: they replace the hoodie colours (and the hat, where they cover the head)
const SKINS = {
  skin_astronaut: { colors: ["#E9EEF7", "#C9D3E6", "#B4C0D8"], coversHead: true },
  skin_ninja: { colors: ["#20232D", "#171922", "#101219"], coversHead: true },
  skin_wizard: { colors: ["#4B2E9E", "#3A2280", "#2D1966"], coversHead: true },
};

function SkinBody({ id }) {
  if (id === "skin_astronaut")
    return (
      <g>
        <rect x="-24" y="176" width="48" height="34" rx="8" fill="#24324A" />
        <circle cx="-11" cy="188" r="4" fill="#E5484D" />
        <circle cx="3" cy="188" r="4" fill="#FFD25A" />
        <rect x="-15" y="198" width="30" height="5" rx="2" fill={EYE} />
      </g>
    );
  if (id === "skin_ninja")
    return (
      <g>
        <path d="M-50 206 Q0 216 50 206 L51 218 Q0 228 -51 218 Z" fill="#E5484D" />
        <path d="M8 214 L18 240 L28 236 L20 212 Z" fill="#C13338" />
      </g>
    );
  if (id === "skin_wizard")
    return (
      <g fill="#FFD25A">
        <path d="M-24 180 l3 7 7 1 -5 5 1 8 -6 -4 -6 4 1 -8 -5 -5 7 -1z" />
        <path d="M22 200 l2 5 5 1 -4 3 1 6 -4 -3 -5 3 1 -6 -3 -3 5 -1z" />
        <rect x="70" y="160" width="6" height="96" rx="3" fill="#8A5A2B" />
        <circle cx="73" cy="156" r="10" fill={EYE} />
      </g>
    );
  return null;
}

function SkinHead({ id }) {
  if (id === "skin_astronaut")
    return (
      <g>
        <circle cx="0" cy="98" r="76" fill="#8fd3ff22" stroke="#C9D3E6" strokeWidth="7" />
        <path d="M-52 62 Q-36 36 -10 30" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" opacity="0.8" />
      </g>
    );
  if (id === "skin_ninja")
    return (
      <g>
        <path d="M-66 108 Q0 120 66 108 Q62 156 0 156 Q-62 156 -66 108 Z" fill="#20232D" />
        <path d="M-64 62 Q0 40 64 62 L66 78 Q0 58 -66 78 Z" fill="#E5484D" />
        <path d="M62 66 L82 52 L78 68 L84 84 L64 76 Z" fill="#C13338" />
      </g>
    );
  if (id === "skin_wizard")
    return (
      <g>
        <path d="M-44 126 Q0 118 44 126 Q30 190 0 204 Q-30 190 -44 126 Z" fill="#F4F6FB" />
        <path d="M-10 134 Q0 144 10 134" fill="none" stroke="#24324A" strokeWidth="4" strokeLinecap="round" />
        <path d="M-58 58 Q0 40 58 58 L8 16 Q4 20 -2 26 Z" fill="#4B2E9E" />
        <path d="M-70 62 Q0 40 70 62 Q0 76 -70 62 Z" fill="#3A2280" />
        <path d="M-4 30 l3 7 7 1 -5 5 1 7 -6 -3 -6 3 1 -7 -5 -5 7 -1z" fill="#FFD25A" />
      </g>
    );
  return null;
}

export default function BotSvg({ mood = "normal", level = 1, wave = false, size = 72, head = false, wear }) {
  const own = useCosmetics();
  const { hat: ownHat, glasses, phones, hoodie, skin } = wear || own;
  const look = SKINS[skin];
  const hat = look?.coversHead ? null : ownHat;
  const [body, sleeve, hood] = look?.colors || HOODIES[hoodie] || ["#0B72F5", "#0958C4", "#0A4FB0"];
  const mouth = mood === "sad" ? "M-11 123 Q0 113 11 123" : mood === "happy" || mood === "stars" ? "M-12 111 Q0 128 12 111" : "M-9 115 Q0 123 9 115";
  return (
    <svg
      className={head ? "db-head-svg" : "db-svg"}
      width={size}
      height={head ? (size * 140) / 164 : (size * 250) / 170}
      viewBox={head ? "-82 18 164 140" : "-85 14 170 250"}
      aria-hidden="true"
    >
      {/* hood behind the head */}
      <path d="M-56 150 Q0 120 56 150 Q34 176 0 176 Q-34 176 -56 150 Z" fill={hood} />
      <rect x="-30" y="230" width="22" height="20" fill="#24324A" />
      <rect x="8" y="230" width="22" height="20" fill="#24324A" />
      <rect x="-40" y="246" width="34" height="13" rx="6" fill="#EF9F27" />
      <rect x="6" y="246" width="34" height="13" rx="6" fill="#EF9F27" />
      <path d="M-46 152 Q0 140 46 152 L54 228 Q0 238 -54 228 Z" fill={body} />
      <path d="M-42 156 Q-70 176 -72 212 L-52 218 Q-48 194 -34 182 Z" fill={sleeve} />
      <circle cx="-62" cy="222" r="11" fill="#CFE2FF" />
      <g className={wave ? "db-wave" : undefined}>
        <path d="M42 156 Q70 176 72 212 L52 218 Q48 194 34 182 Z" fill={sleeve} />
        <circle cx="62" cy="222" r="11" fill="#CFE2FF" />
      </g>
      <path d="M-32 222 L-22 196 L22 196 L32 222 Z" fill={hood} />
      <line x1="-10" y1="160" x2="-12" y2="186" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <line x1="10" y1="160" x2="12" y2="186" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      {level >= 2 && (
        <g>
          <circle cx="28" cy="176" r="10" fill="#FFD25A" />
          <path d="M28 170 l2 4 4 .5 -3 3 1 4.5 -4 -2.5 -4 2.5 1 -4.5 -3 -3 4 -.5z" fill="#8A5A00" />
        </g>
      )}
      <SkinBody id={skin} />
      {hat || look ? null : level >= 4 ? (
        <path d="M-28 50 L-32 22 L-14 36 L0 18 L14 36 L32 22 L28 50 Z" fill="#FFD25A" />
      ) : (
        <g>
          <line x1="0" y1="50" x2="0" y2="34" stroke="#5AA9FF" strokeWidth="5" />
          {level >= 3 && <circle className="db-glow" cx="0" cy="30" r="14" fill={EYE} opacity="0.35" />}
          <circle cx="0" cy="30" r="8" fill={level >= 3 ? EYE : "#EF9F27"} />
        </g>
      )}
      <rect x="-78" y="84" width="16" height="34" rx="8" fill="#5AA9FF" />
      <rect x="62" y="84" width="16" height="34" rx="8" fill="#5AA9FF" />
      <rect x="-66" y="48" width="132" height="106" rx="48" fill="#E8F1FF" />
      <rect x="-52" y="66" width="104" height="70" rx="30" fill="#101B33" />
      <Eyes mood={mood} />
      <path d={mouth} fill="none" stroke={EYE} strokeWidth="4" strokeLinecap="round" />
      <Glasses id={glasses} />
      <Phones id={phones} />
      <Hat id={hat} />
      <SkinHead id={skin} />
    </svg>
  );
}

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

export default function BotSvg({ mood = "normal", level = 1, wave = false, size = 72, head = false, wear }) {
  const own = useCosmetics();
  const { hat, glasses, phones } = wear || own;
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
      <path d="M-56 150 Q0 120 56 150 Q34 176 0 176 Q-34 176 -56 150 Z" fill="#0A4FB0" />
      <rect x="-30" y="230" width="22" height="20" fill="#24324A" />
      <rect x="8" y="230" width="22" height="20" fill="#24324A" />
      <rect x="-40" y="246" width="34" height="13" rx="6" fill="#EF9F27" />
      <rect x="6" y="246" width="34" height="13" rx="6" fill="#EF9F27" />
      <path d="M-46 152 Q0 140 46 152 L54 228 Q0 238 -54 228 Z" fill="#0B72F5" />
      <path d="M-42 156 Q-70 176 -72 212 L-52 218 Q-48 194 -34 182 Z" fill="#0958C4" />
      <circle cx="-62" cy="222" r="11" fill="#CFE2FF" />
      <g className={wave ? "db-wave" : undefined}>
        <path d="M42 156 Q70 176 72 212 L52 218 Q48 194 34 182 Z" fill="#0958C4" />
        <circle cx="62" cy="222" r="11" fill="#CFE2FF" />
      </g>
      <path d="M-32 222 L-22 196 L22 196 L32 222 Z" fill="#0A4FB0" />
      <line x1="-10" y1="160" x2="-12" y2="186" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <line x1="10" y1="160" x2="12" y2="186" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      {level >= 2 && (
        <g>
          <circle cx="28" cy="176" r="10" fill="#FFD25A" />
          <path d="M28 170 l2 4 4 .5 -3 3 1 4.5 -4 -2.5 -4 2.5 1 -4.5 -3 -3 4 -.5z" fill="#8A5A00" />
        </g>
      )}
      {hat ? null : level >= 4 ? (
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
      {glasses && (
        <g fill="#6cb2ff22" stroke="#FFD25A" strokeWidth="4">
          <circle cx="-23" cy="96" r="18" />
          <circle cx="23" cy="96" r="18" />
          <path d="M-5 94 Q0 89 5 94 M-41 94 L-55 90 M41 94 L55 90" fill="none" />
        </g>
      )}
      {phones && (
        <g>
          <path d="M-70 94 C-70 22 70 22 70 94" fill="none" stroke="#2b3a55" strokeWidth="9" />
          <rect x="-81" y="78" width="22" height="46" rx="11" fill="#2b3a55" />
          <rect x="59" y="78" width="22" height="46" rx="11" fill="#2b3a55" />
          <rect x="-77" y="88" width="6" height="26" rx="3" fill={EYE} />
          <rect x="71" y="88" width="6" height="26" rx="3" fill={EYE} />
        </g>
      )}
      {hat && (
        <g>
          <path d="M-48 62 C-46 16 46 16 48 62 Q0 46 -48 62 Z" fill="#E5484D" />
          <path d="M14 52 Q52 46 76 62 Q50 68 40 60 Z" fill="#B4262B" />
          <circle cx="0" cy="28" r="6" fill="#B4262B" />
        </g>
      )}
    </svg>
  );
}

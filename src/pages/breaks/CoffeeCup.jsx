// A steaming cup of coffee.
export default function CoffeeCup() {
  return (
    <svg className="br-cup" viewBox="0 0 260 250" aria-hidden="true">
      <g className="br-steam">
        <path d="M88 96 C70 76 108 62 90 40 C78 26 88 16 94 8" />
        <path d="M122 96 C104 72 144 58 124 34 C112 20 122 10 128 2" />
        <path d="M156 96 C138 76 176 62 158 40 C146 26 156 16 162 8" />
      </g>
      <ellipse cx="122" cy="226" rx="112" ry="16" fill="#cfd8e8" />
      <ellipse cx="122" cy="221" rx="86" ry="11" fill="#e8edf7" />
      <path d="M184 128 h14 a30 30 0 0 1 0 60 h-22" fill="none" stroke="#0b72f5" strokeWidth="15" strokeLinecap="round" />
      <path d="M50 112 h144 v54 c0 32 -26 56 -56 56 h-32 c-30 0 -56 -24 -56 -56 z" fill="#0b72f5" />
      <path d="M66 128 v38 c0 22 14 38 32 44" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="9" strokeLinecap="round" />
      <ellipse cx="122" cy="112" rx="72" ry="15" fill="#eaf1ff" />
      <ellipse cx="122" cy="114" rx="62" ry="10" fill="#6b4226" />
      <ellipse cx="108" cy="113" rx="22" ry="3.5" fill="#a9713f" />
    </svg>
  );
}

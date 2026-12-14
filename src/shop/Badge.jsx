// Streak badge: a shield with a flame-shaped top, bought after reaching the streak.
import { ITEMS } from "./catalog.js";

const TIERS = {
  badge_30: ["#e9a867", "#a8601f"],
  badge_90: ["#e8eef7", "#8593a8"],
  badge_180: ["#ffe27a", "#ef9a00"],
};

export default function Badge({ id, size = 18 }) {
  const tier = TIERS[id];
  if (!tier) return null;
  const label = `${ITEMS[id].name} (${ITEMS[id].about.split(",")[0]})`;
  return (
    <svg className={"cz-badge " + id} width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={label}>
      <title>{label}</title>
      <path
        d="M12 1.2c1.4 3.6 4.2 4 4.6 6.6 1.4-.6 2-2.1 2-3.4 2.1 2 2.9 4.5 2.9 7.1 0 5.900-4.300 9.400-9.500 11.3-5.200-1.900-9.500-5.400-9.500-11.300 0-2.600.8-5.100 2.900-7.100 0 1.300.6 2.800 2 3.4.4-2.600 3.200-3 4.600-6.600z"
        fill={tier[0]}
        stroke={tier[1]}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path d="M12 8.800c.9 2.100 3.600 3.300 3.600 6a3.600 3.600 0 01-7.200 0c0-1.5.8-2.500 1.600-3.200.1 1.100.6 1.700 1.300 1.800-.5-1.400-.1-3.100.7-4.600z" fill={tier[1]} />
    </svg>
  );
}

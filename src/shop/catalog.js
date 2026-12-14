// Names and looks of the shop items. Prices live in the database (shop_items).
export const ITEMS = {
  badge_30: { name: "Bronze flame shield", about: "30-day streak" },
  badge_90: { name: "Silver flame shield", about: "90-day streak" },
  badge_180: { name: "Gold flame shield", about: "180-day streak, animated" },
  theme_neon: { name: "Neon", about: "Code editor theme" },
  theme_matrix: { name: "Matrix", about: "Code editor theme" },
  theme_retro: { name: "Retro", about: "Code editor theme" },
  theme_ocean: { name: "Ocean", about: "Code editor theme" },
  theme_sakura: { name: "Sakura", about: "Code editor theme" },
  theme_midnight: { name: "Midnight", about: "Code editor theme" },
  hat_grad: { name: "Graduation cap", about: "A hat for DevBot" },
  hat_crown: { name: "Crown", about: "A crown for DevBot" },
  glasses_sun: { name: "Sunglasses", about: "Glasses for DevBot" },
  glasses_visor: { name: "Cyber visor", about: "Glasses for DevBot" },
  phones_gamer: { name: "Gaming headset", about: "Headphones with a mic" },
  banner_galaxy: { name: "Galaxy", about: "Profile banner" },
  banner_waves: { name: "Waves", about: "Profile banner" },
  banner_matrix: { name: "Code rain", about: "Profile banner" },
  frame_gold: { name: "Gold", about: "Animated avatar frame" },
  frame_neon: { name: "Neon", about: "Animated avatar frame" },
  frame_fire: { name: "Fire", about: "Animated avatar frame" },
  hat_cap: { name: "Cap", about: "A cap for DevBot" },
  glasses_dark: { name: "Glasses", about: "Glasses for DevBot" },
  phones_studio: { name: "Headphones", about: "Headphones for DevBot" },
  banner_aurora: { name: "Aurora", about: "Profile banner" },
  banner_circuit: { name: "Circuit", about: "Profile banner" },
  banner_sunset: { name: "Sunset", about: "Profile banner" },
  frame_pulse: { name: "Pulse", about: "Animated avatar frame" },
  frame_rainbow: { name: "Rainbow", about: "Animated avatar frame" },
};

export const THEMES = {
  theme_neon: { bg: "#12041f", text: "#f5e9ff", comment: "#9b7fc0", keyword: "#ff4fd8", string: "#39f5e2", number: "#ffd84d", func: "#7ad7ff" },
  theme_matrix: { bg: "#020b04", text: "#b6ffc4", comment: "#4a9a60", keyword: "#35ff6a", string: "#d2ff7a", number: "#7affd1", func: "#f0fff3" },
  theme_ocean: { bg: "#06243a", text: "#d8f3ff", comment: "#6a9bb5", keyword: "#4fc3ff", string: "#7ef0c8", number: "#ffd479", func: "#b8a6ff" },
  theme_sakura: { bg: "#2a1420", text: "#ffe4ef", comment: "#b07a90", keyword: "#ff7eb6", string: "#ffc2a1", number: "#ffe08a", func: "#c9b6ff" },
  theme_midnight: { bg: "#1e1f2e", text: "#e6e6f4", comment: "#7c7f9e", keyword: "#c792ea", string: "#c3e88d", number: "#f78c6c", func: "#82aaff" },
  theme_retro: { bg: "#2b1d0e", text: "#ffe0a8", comment: "#ab8959", keyword: "#ff8a3d", string: "#c9d65b", number: "#ffb454", func: "#7fd1c1" },
};

export const SHOP_ERRORS = {
  NO_COINS: "Not enough coins.",
  STREAK_TOO_SHORT: "Your streak is not long enough for this badge yet.",
  WEEK_LIMIT: "You can restore only 3 days a week.",
  NOTHING_TO_RESTORE: "There is nothing to restore.",
  ALREADY: "This question is already boosted.",
  OWNED: "You already own this.",
};

export const shopError = (e) => SHOP_ERRORS[e?.message] || "Something went wrong. Please try again.";

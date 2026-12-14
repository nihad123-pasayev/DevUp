// Names and looks of the shop items. Prices live in the database (shop_items).
export const ITEMS = {
  badge_30: { name: "Bronze flame shield", about: "30-day streak" },
  badge_90: { name: "Silver flame shield", about: "90-day streak" },
  badge_180: { name: "Gold flame shield", about: "180-day streak, animated" },
  theme_neon: { name: "Neon", about: "Code editor theme" },
  theme_matrix: { name: "Matrix", about: "Code editor theme" },
  theme_retro: { name: "Retro", about: "Code editor theme" },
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

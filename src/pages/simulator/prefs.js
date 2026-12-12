export const DEFAULT_PREFS = { theme: "light", wallpaper: "bloom", accent: "#005fb8", align: "center", clock24: false, icons: true, sound: true, git: true, incidents: true };
export const WALLPAPERS = [["bloom", "Bloom"], ["sunset", "Sunset"], ["forest", "Forest"], ["night", "Night"]];
export const ACCENTS = ["#005fb8", "#7b4fd6", "#0f7b4f", "#c0392b", "#b85c00"];

export const osProps = (prefs) => ({
  "data-theme": prefs.theme,
  "data-wall": prefs.wallpaper,
  style: { "--accent": prefs.accent },
});

// Short two-note chime for a new mail
export function chime() {
  try {
    const ac = new AudioContext();
    [660, 880].forEach((f, i) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.08, ac.currentTime + i * 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + i * 0.14 + 0.25);
      o.connect(g).connect(ac.destination);
      o.start(ac.currentTime + i * 0.14);
      o.stop(ac.currentTime + i * 0.14 + 0.26);
    });
    setTimeout(() => ac.close(), 800);
  } catch {
    /* sound is optional */
  }
}

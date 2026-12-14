import "./motion.css";

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Coins jump out of one element and land in another.
export function flyCoins(from, to, count = 9) {
  if (!from || !to || still() || !from.animate) return;
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  const x0 = a.left + a.width / 2 - 9;
  const y0 = a.top + a.height / 2 - 9;
  const x1 = b.right - 24;
  const y1 = b.top + b.height / 2 - 9;
  for (let i = 0; i < count; i++) {
    const coin = document.createElement("span");
    coin.className = "fly-coin";
    coin.setAttribute("aria-hidden", "true");
    document.body.appendChild(coin);
    const dx = (Math.random() - 0.5) * 160;
    const dy = 20 + Math.random() * 60;
    const flight = coin.animate(
      [
        { transform: `translate(${x0}px, ${y0}px) scale(0.4)`, opacity: 0 },
        { transform: `translate(${x0 + dx}px, ${y0 + dy}px) scale(1.2)`, opacity: 1, offset: 0.35 },
        { transform: `translate(${x1}px, ${y1}px) scale(0.7)`, opacity: 1 },
      ],
      { duration: 900, delay: i * 60, easing: "cubic-bezier(0.45, 0, 0.55, 1)", fill: "both" },
    );
    flight.onfinish = () => coin.remove();
  }
}

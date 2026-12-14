import { useEffect, useRef, useState } from "react";

// Counts from the old value to the new one (the first value is shown as it is).
export default function AnimatedNumber({ value, delay = 0, duration = 800 }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);

  useEffect(() => {
    const start = from.current;
    if (start === value) return undefined;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const timer = setTimeout(() => {
      const t0 = performance.now();
      const step = (now) => {
        const p = reduce ? 1 : Math.min(1, (now - t0) / duration);
        const n = Math.round(start + (value - start) * p);
        from.current = n;
        setShown(n);
        if (p < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, reduce ? 0 : delay);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [value, delay, duration]);

  return <span translate="no">{shown}</span>;
}

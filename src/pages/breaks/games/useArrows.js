import { useEffect, useRef } from "react";

const KEYS = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", w: "up", s: "down", a: "left", d: "right" };

// Arrow keys and swipes. Returns props for the playing area.
export function useArrows(onDir) {
  const handler = useRef(onDir);
  const start = useRef(null);
  useEffect(() => {
    handler.current = onDir;
  });
  useEffect(() => {
    function key(e) {
      const dir = KEYS[e.key];
      if (!dir) return;
      e.preventDefault();
      handler.current(dir);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return {
    onPointerDown: (e) => {
      start.current = { x: e.clientX, y: e.clientY };
    },
    onPointerUp: (e) => {
      if (!start.current) return;
      const x = e.clientX - start.current.x;
      const y = e.clientY - start.current.y;
      start.current = null;
      if (Math.max(Math.abs(x), Math.abs(y)) < 24) return;
      handler.current(Math.abs(x) > Math.abs(y) ? (x > 0 ? "right" : "left") : y > 0 ? "down" : "up");
    },
  };
}

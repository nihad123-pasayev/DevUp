import { useEffect } from "react";
import logo from "/photos/logo.png";

const TEXT = { restart: "Restarting", shutdown: "Shutting down" };

export default function PowerScreen({ mode, onDone }) {
  useEffect(() => {
    if (mode === "sleep") {
      const wake = () => onDone();
      window.addEventListener("keydown", wake);
      return () => window.removeEventListener("keydown", wake);
    }
    const t = setTimeout(onDone, mode === "restart" ? 2600 : 1800);
    return () => clearTimeout(t);
  }, [mode, onDone]);

  if (mode === "sleep") return <button type="button" className="os os-power-screen is-sleep" aria-label="Wake up" onClick={onDone} />;
  return (
    <div className="os os-power-screen" role="status">
      <img src={logo} alt="" />
      <div className="os-spinner" />
      <p>{TEXT[mode]}</p>
    </div>
  );
}

// How a shop item looks, used by the shop and the gift window.
import BotSvg from "../pages/devbot/BotSvg.jsx";
import Badge from "./Badge.jsx";
import { THEMES } from "./catalog.js";
import "../pages/sidebarpages/Shop.css";

export function Coin() {
  return <span className="shop-coin" aria-hidden="true" />;
}

export default function Preview({ item }) {
  if (item.kind === "badge") return <Badge id={item.id} size={56} />;
  if (item.kind === "skin") return <BotSvg size={62} wear={{ skin: item.id }} />;
  if (item.kind === "bubble") return <span className={"shop-bubble " + item.id}>Salam! 👋</span>;
  if (item.kind === "chatbg") return <div className={"shop-banner shop-chatbg " + item.id} />;
  if (item.kind === "namecolor") return <b className={"cz-name shop-name " + item.id}>DevUp</b>;
  if (item.kind === "hoodie") return <BotSvg size={62} wear={{ hoodie: item.id }} />;
  if (item.kind === "editor") {
    const c = THEMES[item.id];
    return (
      <pre className="shop-code" style={{ background: c.bg, color: c.text }} aria-hidden="true">
        <span style={{ color: c.comment }}>{"// hello\n"}</span>
        <span style={{ color: c.keyword }}>const </span>
        <span style={{ color: c.func }}>level</span> = <span style={{ color: c.number }}>7</span>;{"\n"}
        <span style={{ color: c.func }}>log</span>(<span style={{ color: c.string }}>"DevUp"</span>);
      </pre>
    );
  }
  if (item.kind === "banner") return <div className={"cz-banner shop-banner " + item.id} />;
  if (item.kind === "frame") {
    return (
      <span className={"cz-frame " + item.id}>
        <span className="shop-face" />
      </span>
    );
  }
  return <BotSvg head size={96} wear={{ [item.kind]: item.id }} />;
}

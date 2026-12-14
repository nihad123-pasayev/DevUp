// A learner name in the colour they bought.
export default function Name({ color, children }) {
  return color ? <span className={"cz-name " + color}>{children}</span> : children;
}

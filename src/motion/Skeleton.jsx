import "./motion.css";

export default function Skeleton({ h = 16, w = "100%", r, className = "", style }) {
  return (
    <span
      className={"sk " + className}
      style={{ height: h, width: w, borderRadius: r, ...style }}
      aria-hidden="true"
    />
  );
}

export function SkeletonList({ count, h, className = "sk-stack" }) {
  return (
    <div className={className} role="status" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} h={h} />
      ))}
    </div>
  );
}

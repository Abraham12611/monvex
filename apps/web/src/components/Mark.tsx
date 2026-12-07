import { MARK_PATHS, MARK_VIEWBOX } from "./mark";

export function Mark({ color = "var(--accent)", className }: { color?: string; className?: string }) {
  return (
    <svg viewBox={MARK_VIEWBOX} className={className} aria-hidden="true">
      {MARK_PATHS.map((d, i) => (
        <path key={i} d={d} fill={color} />
      ))}
    </svg>
  );
}
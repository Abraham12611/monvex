import { MARK_PATH, MARK_VIEWBOX } from "./mark";

export function Mark({ color = "var(--mint)" }: { color?: string }) {
  return (
    <svg viewBox={MARK_VIEWBOX} aria-hidden="true">
      <path d={MARK_PATH} fill={color} />
    </svg>
  );
}
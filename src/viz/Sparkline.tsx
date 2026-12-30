/** Independently scaled series thumbnail. Null observations break the trace. */
export interface SparklineProps {
  x: readonly number[];
  y: readonly (number | null)[];
  label: string;
  className?: string;
}

export function Sparkline({ x, y, label, className }: SparklineProps) {
  if (!x.length || x.length !== y.length || !x.every(Number.isFinite)) return null;
  let left = Infinity, right = -Infinity, low = Infinity, high = -Infinity;
  x.forEach((v, i) => {
    left = Math.min(left, v);
    right = Math.max(right, v);
    const value = y[i];
    if (value != null && Number.isFinite(value)) {
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
  });
  if (!Number.isFinite(low)) return null;
  const lines: string[] = [];
  const fills: string[] = [];
  let start = "", end = "", path = "";
  function finish() {
    if (!path) return;
    lines.push(path);
    fills.push(path + "L" + end + ",44L" + start + ",44Z");
    path = "";
  }
  x.forEach((v, i) => {
    const value = y[i];
    if (value == null || !Number.isFinite(value)) return finish();
    end = (left === right ? 120 : 2 + (v - left) * 236 / (right - left)).toFixed(2);
    const height = low === high ? 22 : 40 - 36 * (value - low) / (high - low);
    if (!path) start = end;
    path += (path ? "L" : "M") + end + "," + height.toFixed(2);
  });
  finish();
  return (
    <svg viewBox="0 0 240 44" preserveAspectRatio="none" className={className} role="img" aria-label={label}>
      <path d={fills.join("")} fill="currentColor" fillOpacity="0.11" />
      <path d={lines.join("")} fill="none" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.7" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

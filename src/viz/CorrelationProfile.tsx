import { useId } from "react";
import { cx } from "./_cx.js";
import { buildFrame, extentOf, linePath, makeScale, ticks } from "./geometry.js";

export interface CorrelationProfileProps {
  /** Native channel coordinates and signed, precomputed correlations. */
  axis: readonly number[];
  values: readonly (number | null)[];
  title: string;
  xLabel: string;
  /** A reported coordinate, possibly absent from the displayed subset. */
  marker?: number;
  color?: string;
  width?: number;
  height?: number;
  className?: string;
}

/** Preserve missing intervals and a fixed correlation scale across targets. */
export function CorrelationProfile({
  axis, values, title, xLabel, marker, color = "#0d9488",
  width = 410, height = 190, className,
}: CorrelationProfileProps) {
  const id = useId();
  if (axis.length !== values.length || !axis.length || axis.some(x => !Number.isFinite(x))) {
    throw new RangeError("Provide one correlation per finite channel coordinate.");
  }
  const { padding: { left, top }, innerWidth, innerHeight } =
    buildFrame(width, height, { left: 36, top: 14, right: 24, bottom: 40 });
  const bottom = top + innerHeight;
  const right = left + innerWidth;
  const domain = extentOf(axis);
  const x = makeScale(domain, left, right);
  const y = makeScale({ min: -1, max: 1 }, bottom, top);
  const runs: [number, number][][] = [];
  let run: [number, number][] = [];
  let count = 0;
  values.forEach((v, i) => {
    if (v == null || !Number.isFinite(v)) {
      run = [];
      return;
    }
    if (Math.abs(v) > 1 + 1e-12) throw new RangeError("Correlation must lie between −1 and +1.");
    if (!run.length) runs.push(run);
    run.push([x(axis[i]!), y(v)]);
    count++;
  });
  const showMarker = marker != null && marker >= domain.min && marker <= domain.max;
  return (
    <svg className={cx("n4viz", "n4viz-correlation", className)} viewBox={`0 0 ${width} ${height}`}
         role="img" aria-label={title} aria-describedby={id}>
      <desc id={id}>{count} signed coefficients by {xLabel} on a scale from −1 to +1.
        {showMarker ? ` Reference at ${marker}.` : ""}</desc>
      {[-1, -0.5, 0, 0.5, 1].map(t => (
        <g key={t}>
          <line className={t === 0 ? "n4viz-axis" : "n4viz-grid"} x1={left} x2={right} y1={y(t)} y2={y(t)} />
          <text className="n4viz-tick" x={left - 7} y={y(t) + 4} textAnchor="end">{t}</text>
        </g>
      ))}
      {runs.map((points, i) => {
        const first = points[0]!, last = points[points.length - 1]!;
        if (points.length === 1) return <circle key={i} cx={first[0]} cy={first[1]} r={2} fill={color}/>;
        const path = linePath(points);
        return (
          <g key={i}>
            <path d={`${path} L${last[0]} ${y(0)} L${first[0]} ${y(0)} Z`} fill={color} fillOpacity={0.15} />
            <path d={path} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
          </g>
        );
      })}
      {showMarker && <line x1={x(marker)} x2={x(marker)} y1={top} y2={bottom} stroke="currentColor"
          strokeDasharray="3 3"><title>{marker}</title></line>}
      {ticks(domain, 3).map(t => <text className="n4viz-tick" key={t} x={x(t)} y={bottom + 16}
        textAnchor="middle">{Number(t.toPrecision(6))}</text>)}
      <text className="n4viz-axis-label" x={left + innerWidth / 2} y={height - 2} textAnchor="middle">{xLabel}</text>
    </svg>
  );
}

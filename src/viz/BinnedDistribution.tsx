import { useId } from "react";
import { buildFrame, makeScale, ticks } from "./geometry.js";
import { cx } from "./_cx.js";

/** Precomputed equal-width bins. No rebucketing, imputation or fit happens in the chart. */
export interface BinnedDistributionProps {
  edges: readonly number[];
  counts: readonly number[];
  xLabel: string;
  yLabel?: string;
  title: string;
  color?: string;
  width?: number;
  height?: number;
  reference?: { value: number; label: string };
  className?: string;
}

const label = (n: number) => Number(n.toPrecision(5)).toString();

export function BinnedDistribution({
  edges, counts, xLabel, yLabel = "Count", title, color = "#0d9488",
  width = 400, height = 220, reference, className,
}: BinnedDistributionProps) {
  const id = useId();
  if (!counts.length || counts.length + 1 !== edges.length ||
      counts.some(n => !Number.isSafeInteger(n) || n < 0) ||
      edges.some((v, i) => !Number.isFinite(v) || (i > 0 && v <= edges[i - 1]!))) {
    throw new RangeError("Counts require finite increasing bin edges and one nonnegative integer per interval.");
  }
  const min = edges[0]!, max = edges[edges.length - 1]!;
  const step = (max - min) / counts.length;
  if (edges.some((v, i) => Math.abs(v - (min + i * step)) > step * 1e-6)) {
    throw new RangeError("A count histogram requires equal bin widths.");
  }
  const peak = counts.reduce((a, b) => Math.max(a, b), 1);
  const { padding: { left, top }, innerWidth, innerHeight } =
    buildFrame(width, height, { left: 44, right: 18, top: 24, bottom: 43 });
  const bottom = top + innerHeight;
  const x = makeScale({ min, max }, left, left + innerWidth);
  const y = makeScale({ min: 0, max: peak }, bottom, top);
  const marker = reference && reference.value >= min && reference.value <= max ? x(reference.value) : null;
  const anchor = marker && marker > width / 2 ? "end" : "start";
  return (
    <svg className={cx("n4viz", "n4viz-binned", className)} viewBox={`0 0 ${width} ${height}`}
         role="img" aria-label={title} aria-describedby={id}>
      <desc id={id}>{yLabel} by {xLabel}. {counts.reduce((a, b) => a + b, 0)} across {counts.length} bins from {min} to {max}.</desc>
      {ticks({ min: 0, max: peak }, 3).filter(Number.isInteger).map(t => (
        <g key={t}>
          <line className="n4viz-grid" x1={left} x2={left + innerWidth} y1={y(t)} y2={y(t)} />
          <text className="n4viz-tick" x={left - 7} y={y(t) + 4} textAnchor="end">{t}</text>
        </g>
      ))}
      {counts.map((n, i) => {
        const a = edges[i]!, b = edges[i + 1]!, gap = Math.min(2, innerWidth / counts.length * .16);
        return <rect key={i} x={x(a) + gap / 2} y={y(n)} width={x(b) - x(a) - gap} height={bottom - y(n)} rx="2" fill={color}>
          <title>{`${label(a)} – ${label(b)} · ${n}`}</title>
        </rect>;
      })}
      {reference && marker !== null && <g>
        <line x1={marker} x2={marker} y1={top - 4} y2={bottom} stroke="currentColor" strokeDasharray="3 3" />
        <text x={marker} y={top - 9} textAnchor={anchor} fontSize={11}>{reference.label}</text>
      </g>}
      {ticks({ min, max }, 4).map(t => <text className="n4viz-tick" key={t} x={x(t)} y={bottom + 17} textAnchor="middle">{label(t)}</text>)}
      <text className="n4viz-axis-label" x={left + innerWidth / 2} y={height - 3} textAnchor="middle">{xLabel}</text>
    </svg>
  );
}

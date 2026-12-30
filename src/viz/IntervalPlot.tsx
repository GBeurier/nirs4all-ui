import { useId } from "react";
import { cx } from "./_cx.js";
import { extentOf, makeScale, ticks } from "./geometry.js";

export interface ReportedInterval {
  label: string;
  min: number;
  max: number;
  quartiles?: readonly [number, number, number];
  color?: string;
}

export interface IntervalPlotProps {
  intervals: readonly ReportedInterval[];
  title: string;
  xLabel: string;
  className?: string;
}

/** Draw reported ranges on one common axis. Optional quartiles are supplied by the owner. */
export function IntervalPlot({ intervals, title, xLabel, className }: IntervalPlotProps) {
  const id = useId();
  if (!intervals.length || intervals.some(({ min, max, quartiles }) => {
    const values = [min, ...(quartiles ?? []), max];
    return values.some((v, i) => !Number.isFinite(v) || (i > 0 && values[i - 1]! > v));
  })) throw new RangeError("Reported intervals need finite, ordered bounds and quartiles.");
  const extent = extentOf(intervals.flatMap(({ min, max }) => [min, max]));
  const many = intervals.length > 1;
  const width = many ? 620 : 410, height = intervals.length * 38 + 61;
  const left = many ? 106 : 26, right = width - 27;
  const x = makeScale(extent, left, right);
  const summary = intervals.map(({ label, min, max, quartiles }) =>
    `${label} · ${min} to ${max}${quartiles ? " · quartiles " + quartiles.join(", ") : ""}`);
  return (
    <svg className={cx("n4viz", "n4viz-intervals", className)} viewBox={`0 0 ${width} ${height}`}
         role="img" aria-label={title} aria-describedby={id}>
      <desc id={id}>{summary.join(". ")}</desc>
      {ticks(extent, 4).map(t => (
        <g key={t}>
          <line className="n4viz-grid" x1={x(t)} x2={x(t)} y1={7} y2={height - 44} />
          <text className="n4viz-tick" x={x(t)} y={height - 25} textAnchor="middle">{Number(t.toPrecision(5))}</text>
        </g>
      ))}
      {intervals.map(({ label, min, max, quartiles: q, color = "#0d9488" }, i) => (
        <g key={i} transform={`translate(0 ${32 + i * 38})`}>
          <title>{summary[i]}</title>
          {many && <text x={left - 12} y={4} className="n4viz-axis-label" textAnchor="end">
            {label.length > 13 ? label.slice(0, 12) + "…" : label}
          </text>}
          <line x1={x(min)} x2={x(max)} stroke={color} strokeWidth={q ? 2 : 8} strokeLinecap="round" />
          {q && <>
            <path d={`M${x(min)},-7v14 M${x(max)},-7v14`} stroke={color} strokeWidth="2" />
            <rect x={x(q[0])} y={-13} width={x(q[2]) - x(q[0])} height={26} rx={3} fill={color} />
            <line x1={x(q[1])} x2={x(q[1])} y1={-17} y2={17} stroke="currentColor" strokeWidth="2" />
          </>}
        </g>
      ))}
      <text className="n4viz-axis-label" x={(left + right) / 2} y={height - 5} textAnchor="middle">{xLabel}</text>
    </svg>
  );
}

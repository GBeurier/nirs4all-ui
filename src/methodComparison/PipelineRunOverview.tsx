import { useEffect, useId, useMemo, useRef, useState } from "react";
import { compactNumber } from "./measurementDisplay.js";
import type { PipelineRunPoint } from "./pipelineRunPoints.js";

export interface PipelineRunDetails {
  archive: string;
  href: string;
  originalHref?: string;
  runtime: string;
  recipe: unknown;
}

export interface PipelineRunOverviewProps {
  runs: readonly PipelineRunPoint[];
  onSelect: (run: PipelineRunPoint) => void;
  selected?: string;
  details?: PipelineRunDetails;
  status?: string;
  /** Execution mode named in the chart summary and table caption. Defaults to the n4a pipeline mode. */
  mode?: string;
  /** Use host-provided filtering and run tables. */
  chartOnly?: boolean;
}

function implementationKey(run: PipelineRunPoint) {
  return JSON.stringify([run.role, run.implementationId ?? run.implementation, run.language, run.version]);
}

const format = (value: number | undefined) => value === undefined ? "—" : compactNumber(value);

/** The conclusion of the chart in words, for readers who cannot see the marks. */
function summarize(runs: readonly PipelineRunPoint[], metric: string | undefined, mode: string, chartOnly: boolean) {
  const checked = runs.filter(run => run.outcome);
  const total = `${runs.length} ${chartOnly ? "" : "archived "}${mode} run${runs.length === 1 ? "" : "s"}`;
  if (!checked.length) return `${total}. No run has a recorded comparison.`;
  const count = (outcome: string) => checked.filter(run => run.outcome === outcome).length;
  const warnings = count("warning");
  const other = checked.length - count("pass") - count("fail") - warnings;
  const differences = checked.flatMap(run => run.metric === metric && run.difference !== undefined ? [Math.abs(run.difference)] : []);
  return [`${checked.length} of ${total} ${checked.length === 1 ? "was" : "were"} compared with a recorded comparator: ${count("pass")} pass`,
    `${count("fail")} fail`, warnings ? `${warnings} warning` : undefined, other ? `${other} limited or unavailable` : undefined].filter(Boolean).join(", ") + "."
    + (differences.length && metric ? ` Largest difference ${format(Math.max(...differences))} (${metric}).` : "");
}
interface MeanMark {
  type: "delta" | "time";
  label: string;
  value: number;
  count: number;
}

function meanMarks(runs: PipelineRunPoint[], metric: string | undefined, relativeTime: boolean): MeanMark[] {
  const values = new Map<string, { type: MeanMark["type"]; label: string; samples: number[] }>();
  function add(type: MeanMark["type"], label: string, value: number | undefined, series?: string) {
    if (value === undefined) return;
    const key = JSON.stringify([type, series ?? label]);
    const entry = values.get(key) ?? { type, label, samples: [] };
    entry.samples.push(value);
    values.set(key, entry);
  }
  for (const run of runs) {
    if (run.baseline) add("delta", "Reference baseline", 0);
    else if (run.metric === metric) add("delta", `vs ${run.comparison ?? "recorded comparator"}`, run.difference, run.comparisonSeriesId);
    const timing = [relativeTime ? "Time change (%)" : "Time (ms)", run.hardware, run.timingScope, run.timingStatistic]
      .filter(Boolean).join(" · ");
    add("time", timing, relativeTime ? run.timeChange : run.milliseconds,
      JSON.stringify([run.timingContextId ?? timing, relativeTime ? run.timingBaselineId ?? run.comparison : null]));
  }
  return [...values.values()].map(({ type, label, samples }) => ({
    type, label, value: samples.reduce((sum, value) => sum + value / samples.length, 0), count: samples.length,
  }));
}

const top = 27;
const bottom = 226;
const gutter = 86;
const height = 300;

function extremes(values: number[]) {
  return { low: Math.min(0, ...values), high: Math.max(0, ...values) };
}

function position(value: number, domain: ReturnType<typeof extremes>, zero: number) {
  return value >= 0
    ? zero - (zero - top) * value / (domain.high || 1)
    : zero + (bottom - zero) * value / (domain.low || -1);
}

export function PipelineRunOverview({ runs, onSelect, selected, details, status, mode = "n4a pipeline", chartOnly = false }: PipelineRunOverviewProps) {
  const heading = useId();
  const inspection = useRef<HTMLElement>(null);
  const [pickedDataset, setPickedDataset] = useState("");
  const [pickedMetric, setPickedMetric] = useState("");
  const [pickedTiming, setPickedTiming] = useState("relative");
  const datasets = useMemo(() => new Map(runs.map(run => [run.scenario, run.dataset])), [runs]);
  const byMean = !chartOnly && pickedDataset === "mean";
  const dataset = !chartOnly && pickedDataset.startsWith("case:") ? pickedDataset.slice(5) : "";
  const scoped = useMemo(() => runs.filter(run => !dataset || run.scenario === dataset), [runs, dataset]);
  const metrics = [...new Set(scoped.flatMap(run => run.metric ? [run.metric] : []))];
  const metric = !chartOnly && metrics.includes(pickedMetric) ? pickedMetric : metrics[0];
  const implementations = new Map<string, PipelineRunPoint[]>();
  scoped.forEach(run => {
    const key = implementationKey(run);
    const group = implementations.get(key) ?? [];
    group.push(run);
    implementations.set(key, group);
  });
  const width = Math.max(660, 2 * gutter + implementations.size * 125);
  const spacing = (width - 2 * gutter) / Math.max(1, implementations.size);
  const differences = extremes(scoped.flatMap(run => run.metric === metric && run.difference !== undefined ? [run.difference] : []));
  const hasRelativeTime = scoped.some(run => run.timeChange !== undefined);
  const hasElapsedTime = scoped.some(run => run.milliseconds !== undefined);
  const relativeTime = hasRelativeTime && (pickedTiming === "relative" || !hasElapsedTime);
  const timeFor = (run: PipelineRunPoint) => relativeTime ? run.timeChange : run.milliseconds;
  const timingLabel = relativeTime ? "Elapsed-time change (%)" : "Recorded elapsed time (ms)";
  const speeds = extremes(scoped.flatMap(run => timeFor(run) === undefined ? [] : [timeFor(run)!]));
  const zero = differences.low < 0 || speeds.low < 0 ? 151 : bottom;
  const averages = byMean ? [...implementations].map(([key, group]) => ({
    key, label: group[0]!.implementation, marks: meanMarks(group, metric, relativeTime),
  })) : [];
  const inspected = runs.find(run => run.archive === selected);
  useEffect(() => {
    if (selected) inspection.current?.scrollIntoView?.({ block: "nearest" });
  }, [selected]);

  function ticks(domain: ReturnType<typeof extremes>, x: number, description: string, right: boolean) {
    return <g>
      <text x={x} y={17} textAnchor={right ? "end" : "start"}>{description}</text>
      {[...new Set([domain.high, 0, domain.low])].map(value =>
        <text key={value} x={x + (right ? 6 : -6)} y={position(value, domain, zero) + 4}
          textAnchor={right ? "start" : "end"}>{format(value)}</text>)}
    </g>;
  }

  return <section className="n4-run-overview" aria-labelledby={heading}>
    <header className="n4-replay-heading">
      <div><h2 id={heading}>Runs by implementation</h2><small>{scoped.length} {chartOnly ? "runs" : "archived runs"}</small></div>
      {!chartOnly && datasets.size > 1 && <label>Dataset <select aria-label="Dataset" value={pickedDataset} onChange={event => setPickedDataset(event.target.value)}>
        <option value="">All runs</option>
        <option value="mean">Mean across datasets</option>
        {[...datasets].map(([id, label]) => <option key={id} value={`case:${id}`}>{label}</option>)}
      </select></label>}
      {!chartOnly && metrics.length > 1 && <label>Difference metric <select aria-label="Difference metric" value={metric} onChange={event => setPickedMetric(event.target.value)}>
        {metrics.map(option => <option key={option}>{option}</option>)}
      </select></label>}
      {hasRelativeTime && hasElapsedTime && <label>Timing <select aria-label="Timing" value={pickedTiming} onChange={event => setPickedTiming(event.target.value)}>
        <option value="relative">Change from reference (%)</option>
        <option value="elapsed">Recorded elapsed time (ms)</option>
      </select></label>}
    </header>
    <figure>
      <div className="n4-run-plot-scroll" role="region" tabIndex={0} aria-label={chartOnly ? "Run comparison chart" : "Archived runs chart"}>
        <div className="n4-run-plot" style={{ width, height }}>
          <svg width={width} height={height} aria-hidden="true">
            <path d={`M${gutter},${top}V${bottom} M${width - gutter},${top}V${bottom}`} className="n4-run-axis" />
            <line x1={gutter} x2={width - gutter} y1={zero} y2={zero} className="n4-run-baseline" />
            {ticks(differences, gutter, metric ?? "Numerical difference", false)}
            {(hasRelativeTime || hasElapsedTime) && ticks(speeds, width - gutter, timingLabel, true)}
            {averages.flatMap(({ key, marks }, i) => marks.map((mark, j) => {
              const x = gutter + spacing * (i + 0.5 + (j / Math.max(1, marks.length - 1) - (marks.length > 1 ? 0.5 : 0)) * 0.54);
              const y = position(mark.value, mark.type === "delta" ? differences : speeds, zero);
              return <g key={`${key}/${j}`}>
                <title>{`${mark.label}: ${mark.value} (n = ${mark.count})`}</title>
                {mark.type === "delta" ? <circle className="n4-run-mean is-delta" cx={x} cy={y} r={5} />
                  : <rect className="n4-run-mean is-time" x={x - 4} y={y - 4} width={8} height={8} rx={1} />}
              </g>;
            }))}
            {[...implementations].map(([id, group], i) => <g key={id}>
              <text x={gutter + spacing * (i + 0.5)} y={252} textAnchor="middle">
                {group[0]!.implementation.length > 21 ? `${group[0]!.implementation.slice(0, 20)}…` : group[0]!.implementation}
              </text>
              <text x={gutter + spacing * (i + 0.5)} y={270} textAnchor="middle" className="n4-run-role">{group[0]!.role}</text>
            </g>)}
          </svg>
          {!byMean && [...implementations.values()].flatMap((group, i) => group.flatMap((run, j) => {
            const x = gutter + spacing * (i + 0.5 + (j / Math.max(1, group.length - 1) - (group.length > 1 ? 0.5 : 0)) * 0.68);
            const delta = run.baseline ? 0 : run.metric === metric ? run.difference : undefined;
            const marks = [
              { type: "delta", value: delta, domain: differences, label: run.baseline ? "Baseline" : `Difference ${format(delta)}` },
              { type: "time", value: timeFor(run), domain: speeds, label: relativeTime
                ? `Elapsed-time change ${format(run.timeChange)}%` : `Recorded elapsed time ${format(run.milliseconds)} ms` },
            ].filter(mark => mark.value !== undefined);
            return marks.map(mark => <button key={`${run.archive}/${mark.type}`} type="button" className={`n4-run-point is-${mark.type}`}
              style={{ left: x + (mark.type === "time" ? 5 : -5), top: position(mark.value!, mark.domain, zero) }}
              aria-pressed={selected === run.archive}
              title={[run.implementation, run.dataset, mark.label, mark.type === "time" ? run.timingScope
                : !run.baseline && run.comparison && `vs ${run.comparison}`].filter(Boolean).join(" · ")}
              aria-label={`Inspect ${run.implementation}, ${run.dataset}, ${mark.label}`}
              onClick={() => onSelect(run)}><span aria-hidden="true" /></button>);
          }))}
        </div>
      </div>
      <figcaption className="n4-run-legend">
        <span className="n4-run-summary">{summarize(scoped, metric, mode, chartOnly)}</span>
        <span><i className="n4-run-symbol is-delta" aria-hidden="true" /> Difference vs recorded comparator</span>
        {(hasRelativeTime || hasElapsedTime) && <span><i className="n4-run-symbol is-time" aria-hidden="true" /> {relativeTime
          ? "Elapsed-time change vs reference" : "Recorded elapsed time"}</span>}
        <span>{relativeTime ? "Positive time change means slower. Ratios use matched local measurements."
          : hasElapsedTime ? "Timing boundaries can vary between runs. See the measurement details." : "Timing is unavailable for these runs."}</span>
      </figcaption>
    </figure>
    {inspected && <section ref={inspection} className="n4-run-inspection" aria-label="Selected pipeline run">
      <h3>{inspected.implementation}</h3>
      <p>{inspected.dataset} · {inspected.role}</p>
      {status && <p role="status">{status}</p>}
      {details?.archive === inspected.archive && <>
        <p>{details.runtime} · <a href={details.href} download>Download the results archive</a>
          {details.originalHref && <> · <a href={details.originalHref} download>Download original n4a run</a></>}
        </p>
        <details open><summary>Pipeline parameters</summary><pre>{JSON.stringify(details.recipe, null, 2)}</pre></details>
      </>}
    </section>}
    {byMean && <details className="n4-run-data">
      <summary>Mean values by implementation</summary>
      <p className="n4-run-note">Mean values keep different comparators, metrics and timing protocols in separate groups.</p>
      <div className="n4-ledger-scroll" role="region" aria-label="Mean measurements" tabIndex={0}>
        <table aria-label="Mean measurements"><thead><tr>
          <th scope="col">Implementation</th><th scope="col">Measurement</th><th scope="col">Mean</th><th scope="col">Runs</th>
        </tr></thead><tbody>{averages.flatMap(({ key, label, marks }) => marks.map((mark, j) => <tr key={`${key}/${j}`}>
          <th scope="row">{label}</th><td>{mark.label}</td><td title={String(mark.value)}>{format(mark.value)}</td><td>{mark.count}</td>
        </tr>))}</tbody></table>
      </div>
    </details>}
    {!chartOnly && <details className="n4-run-data">
      <summary>Chart data and run details</summary>
      <p className="n4-run-note">
        Values are rounded to three significant digits; the exact value is in the tooltip. A dash means not recorded.
        A positive time change means slower than the baseline.
      </p>
      <div className="n4-ledger-scroll" role="region" aria-label="Archived run measurements" tabIndex={0}>
        <table aria-label="Archived run measurements">
          <caption>{`Archived ${mode} runs`}</caption>
          <thead><tr><th scope="col">Implementation</th><th scope="col">Dataset</th><th scope="col">Comparison</th>
            <th scope="col">Difference</th><th scope="col">Time change</th><th scope="col">Elapsed time</th></tr></thead>
          <tbody>{scoped.map(run => <tr key={run.archive}>
            <th scope="row"><button type="button" onClick={() => onSelect(run)}>{run.implementation}</button><small>{run.role} · {run.language} {run.version}</small></th>
            <td>{run.dataset}</td><td>{run.baseline ? "Baseline" : run.comparison ?? "—"}
              {run.baseline && run.comparison && <small>Checked against {run.comparison}</small>}{run.outcome && <small>{run.outcome}</small>}</td>
            <td title={run.difference?.toString()}>{format(run.difference)}{run.reportedMetric && <small>{run.reportedMetric}</small>}</td>
            <td>{run.timeChange === undefined ? "—" : `${format(run.timeChange)}%`}</td>
            <td title={run.timingScope}>{run.milliseconds === undefined ? "—" : `${format(run.milliseconds)} ms`}{run.hardware && <small>{run.hardware}</small>}
              {run.timingSource === "archive" && <small>{run.timingScope}</small>}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </details>}
  </section>;
}

import { useState } from "react";
import { ChartDataTable } from "../qualification/ChartDataTable.js";
import { PredictionScatter } from "../viz/PredictionScatter.js";
import { ResidualPlot } from "../viz/ResidualPlot.js";
import { compactNumber } from "./measurementDisplay.js";

export interface ReplayObservation {
  id: string;
  observed?: number;
  prediction: number;
  reference?: number;
  residual?: number;
  referenceResidual?: number;
  residualDifference?: number;
}

export interface ReplayResult {
  label: string;
  executionLabel?: string;
  observations: ReplayObservation[];
  rmse?: number;
  referenceRmse?: number;
  rmseDifference?: number;
  comparisons?: { label: string; difference: number; passed: boolean }[];
}

export interface PipelineReplayProps {
  scenarios: { id: string; label: string }[];
  selected: string;
  status: string;
  busy: boolean;
  canRun: boolean;
  sourceName?: string;
  archives?: { label: string; href: string }[];
  result?: ReplayResult;
  onSelect: (id: string) => void;
  onRun: () => void;
  onDataset: (file: File) => void;
  onDownloadDataset: () => void;
}

const views = {
  prediction: "Predicted vs observed",
  residual: "Tested run residuals",
  reference: "Reference residuals",
  difference: "Difference in residuals",
} as const;

const fmt = (value: number | undefined) => value === undefined ? "—" : compactNumber(value);

function ReplayDiagnostics({ result }: { result: ReplayResult }) {
  const [picked, setPicked] = useState<keyof typeof views>("residual");
  const execution = result.executionLabel ?? "Tested run";
  const chartLabels = { ...views, residual: `${execution} residuals` };
  const data = result.observations;
  const observed = data.some(row => row.observed !== undefined);
  const compared = data.some(row => row.reference !== undefined);
  const available = observed ? compared ? Object.keys(views) : ["prediction", "residual"] : [];
  const view = available.includes(picked) ? picked : "residual";
  const magnitude = data.reduce((max, row) => Math.max(max, Math.abs(row.residualDifference ?? 0)), 0);
  const exponent = magnitude > 0 && magnitude < 0.001 ? Math.max(-308, Math.floor(Math.log10(magnitude))) : 0;
  const differenceScale = 10 ** exponent;
  const values = data.map(row => [row.id, row.observed ?? null, row.prediction, row.reference ?? null,
    row.residual ?? null, row.referenceResidual ?? null, row.residualDifference ?? null]);
  return <section className="n4-replay-results" aria-label="Replay diagnostics">
    <header className="n4-replay-heading">
      <div><h2>{result.label}</h2><small>{data.length} evaluation {data.length === 1 ? "sample" : "samples"}</small></div>
      {available.length > 0 && <label>Chart <select aria-label="Diagnostic chart" value={view}
        onChange={event => setPicked(event.target.value as keyof typeof views)}>
        {available.map(key => <option key={key} value={key}>{chartLabels[key as keyof typeof views]}</option>)}
      </select></label>}
    </header>
    {(result.rmse !== undefined || result.comparisons?.length) && <dl className="n4-replay-metrics">
      {result.rmse !== undefined && <div><dt>{execution} RMSE</dt><dd>{fmt(result.rmse)}</dd></div>}
      {result.referenceRmse !== undefined && <div><dt>Reference RMSE</dt><dd>{fmt(result.referenceRmse)}</dd></div>}
      {result.rmseDifference !== undefined && <div><dt>Δ RMSE</dt><dd>{fmt(result.rmseDifference)}</dd></div>}
      {result.comparisons?.map(item => <div key={item.label} title={item.passed ? "Within tolerance" : "Outside tolerance"}>
        <dt>{item.label}</dt><dd className={item.passed ? "is-pass" : "is-fail"}>
          {fmt(item.difference)} <small>{item.passed ? "within tolerance" : "outside tolerance"}</small></dd>
      </div>)}
    </dl>}
    {observed && <figure className="n4-replay-chart">
      {view === "prediction" ? <PredictionScatter width={600} height={280} points={data.flatMap(row => row.observed === undefined ? [] : [{ actual: row.observed, predicted: row.prediction }])} />
        : <ResidualPlot width={600} height={260} sigmaBand={view !== "difference"} title={chartLabels[view]}
          xLabel={view === "reference" ? "Reference prediction" : `${execution} prediction`}
          yLabel={view === "difference" ? `Δ residual${exponent === 0 ? "" : ` (×10^${exponent})`}` : "Observed − predicted"}
          points={data.flatMap(row => {
            const residual = view === "difference" ? row.residualDifference : view === "reference" ? row.referenceResidual : row.residual;
            return residual === undefined ? [] : [{ predicted: view === "reference" ? row.reference ?? NaN : row.prediction,
              residual: view === "difference" ? residual / differenceScale : residual }];
          })} />}
      <figcaption>{view === "difference" ? `A positive value means the ${execution} residual is larger than the reference residual.` : chartLabels[view]}</figcaption>
    </figure>}
    <ChartDataTable locale="en" caption="Predictions and residuals by sample"
      columns={["Sample", "Observed", `${execution} prediction`, "Reference prediction", `${execution} residual`, "Reference residual", "Δ residual"]}
      rows={values} open={!observed} />
  </section>;
}

export function PipelineReplay(props: PipelineReplayProps) {
  return <section className="n4-replay" aria-label="Pipeline replay playground">
    <div className="n4-replay-controls">
      <label>Dataset <select aria-label="Dataset" value={props.selected} disabled={props.busy} onChange={event => props.onSelect(event.target.value)}>
        {props.scenarios.map(scenario => <option key={scenario.id} value={scenario.id}>{scenario.label}</option>)}
      </select></label>
      <button className="n4-replay-run" type="button" disabled={props.busy || !props.canRun} onClick={props.onRun}>Run in WebAssembly</button>
      <label className="n4-replay-import">Use local data <input aria-label="Use local data" type="file" accept=".json,application/json"
        disabled={props.busy || !props.canRun} onChange={event => {
          const file = event.target.files?.[0];
          if (file) props.onDataset(file);
          event.target.value = "";
        }} /></label>
      <button type="button" disabled={props.busy || !props.canRun} onClick={props.onDownloadDataset}>Download input template</button>
      {props.sourceName && <button type="button" disabled={props.busy} onClick={() => props.onSelect(props.selected)}>Use test data</button>}
    </div>
    {props.sourceName && <small className="n4-replay-source">Local data · {props.sourceName}</small>}
    <p role="status" className="n4-replay-status">{props.status}</p>
    {props.result && <ReplayDiagnostics result={props.result} />}
    {props.archives?.length ? <div className="n4-replay-archives" aria-label="Qualification archives">
      {props.archives.map(archive => <a key={archive.href} href={archive.href} download>{archive.label} ↓</a>)}
    </div> : null}
  </section>;
}

import { useState } from "react";

import { chainLabel } from "./analysis.js";
import { Inspector, type InspectorProps } from "./Inspector.js";
import type { InspectorChain, ScoreRef } from "./types.js";

export interface InspectorTrial {
  id: string;
  status: string;
  params: Readonly<Record<string, unknown>>;
  score: number | null;
  elapsedMs?: number;
  error?: string;
}

export interface InspectorSearch {
  id: string;
  label: string;
  metric: string;
  /** A final fit and a validation fold are separate searches. */
  final?: boolean;
  params: Readonly<Record<string, unknown>>;
  trials: readonly InspectorTrial[];
}

export interface RunVariant extends InspectorChain {
  status: "ok" | "partial" | "failed";
  error?: string;
  choices?: readonly { operator: string; params: Readonly<Record<string, unknown>> }[];
  searches?: readonly InspectorSearch[];
  /** Owner-supplied explanations for this variant, in original order. */
  explanation?: readonly string[];
}

export interface RunInspectorProps extends Pick<InspectorProps,
  "predictions" | "unavailablePredictions" | "onRequestPredictions" | "loadingPredictions" |
  "onExportSamples" | "availableViews" | "layout" | "onLayoutChange" | "compare" | "onCompareChange"> {
  runId: string;
  name: string;
  target: string;
  holdout: string;
  variants: readonly RunVariant[];
  /** Only scoring contexts that the host has made available. */
  scoreRefs: readonly ScoreRef[];
  selectedId: string | null;
  keptId?: string;
  onSelect: (runId: string, variantId: string) => void;
  onKeep?: (runId: string, variantId: string) => void;
  onOpenPipeline?: (runId: string, variantId: string) => void;
  onOpenPlayground?: (runId: string, variantId: string) => void;
  onUndo?: () => void;
  onRedo?: () => void;
  error?: string;
}

function Settings({ params }: { params: Readonly<Record<string, unknown>> }) {
  return <dl>{Object.entries(params).map(([name, value]) => (
    <div key={name}><dt>{name}</dt><dd><code>{JSON.stringify(value)}</code></dd></div>
  ))}</dl>;
}

const time = (ms: number | undefined) => ms == null ? "—" : ms.toFixed(1);
const score = (value: number | null | undefined) => value != null && Number.isFinite(value) ? String(value) : "—";

function Trials({ searches }: { searches: readonly InspectorSearch[] }) {
  const [id, setId] = useState<string>();
  const current = searches.find(search => search.id === id) ?? searches.find(search => search.final) ?? searches[0];
  if (!current) return <p>No searches recorded for this variant.</p>;
  return (
    <>
      <label>Search for{" "}
        <select value={current.id} onChange={event => setId(event.currentTarget.value)}>
          {searches.map(search => <option key={search.id} value={search.id}>{search.label}</option>)}
        </select>
      </label>
      <strong>Selected settings</strong>
      <Settings params={current.params} />
      <div className="n4project-scroll">
        <table aria-label="Search trials">
          <thead><tr><th>Trial</th><th>Settings</th><th>{current.metric}</th><th>Status</th><th>Time (ms)</th></tr></thead>
          <tbody>{current.trials.map(trial => (
            <tr key={trial.id}>
              <th scope="row">{trial.id}</th>
              <td><Settings params={trial.params} /></td>
              <td>{score(trial.score)}</td>
              <td>{trial.status}{trial.error && <p>{trial.error}</p>}</td>
              <td>{time(trial.elapsedMs)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </>
  );
}

const views = ["Explain", "Variants", "Failures", "Trials", "Compare"] as const;
type RunView = (typeof views)[number];

function RunDetails({ runId, name, target, holdout, variants, scoreRefs, selectedId, keptId,
  onSelect, onKeep, onOpenPipeline, onOpenPlayground, onUndo, onRedo, error, ...inspector }: RunInspectorProps) {
  const [view, setView] = useState<RunView>("Explain");
  const [order, setOrder] = useState<"recorded" | "asc" | "desc">("recorded");
  const selected = variants.find(variant => variant.id === selectedId);
  const completed = variants.filter(variant => variant.status === "ok");
  const incomplete = variants.filter(variant => variant.status !== "ok");
  const rows = view === "Failures" ? incomplete : variants;
  const ordered = order === "recorded" ? rows : [...rows].sort((a, b) => {
    if (a.fitTimeMs == null) return b.fitTimeMs == null ? 0 : 1;
    if (b.fitTimeMs == null) return -1;
    return (a.fitTimeMs - b.fitTimeMs) * (order === "asc" ? 1 : -1);
  });

  return (
    <section className="n4project" aria-label="Run inspector">
      <div className="n4project-bar">
        <strong>{name}</strong><span>Target · {target}</span><span>Retained test · {holdout}</span>
        <span>{completed.length} of {variants.length} completed</span>
        {onUndo && <button type="button" onClick={onUndo}>Undo</button>}
        {onRedo && <button type="button" onClick={onRedo}>Redo</button>}
      </div>
      {error && <p role="alert">{error}</p>}
      <nav className="n4project-bar" aria-label="Run views">
        {views.map(label => (
          <button type="button" key={label} aria-pressed={view === label} onClick={() => setView(label)}>
            {label}{label === "Failures" && ` (${incomplete.length})`}
          </button>
        ))}
      </nav>
      {selected && (
        <div className="n4project-bar">
          <strong>{chainLabel(selected)}</strong>
          <span>{selected.status}</span>
          {selected.id === keptId && <strong>Kept</strong>}
          {onKeep && selected.status === "ok" && (
            <button type="button" disabled={selected.id === keptId} onClick={() => onKeep(runId, selected.id)}>Keep variant</button>
          )}
          {onOpenPipeline && <button type="button" onClick={() => onOpenPipeline(runId, selected.id)}>Edit a copy</button>}
          {onOpenPlayground && <button type="button" onClick={() => onOpenPlayground(runId, selected.id)}>Explore data</button>}
        </div>
      )}
      {!selected && (view === "Explain" || view === "Trials") && <p>Select a variant from the Variants view.</p>}
      {view === "Explain" && selected && (
        <article>
          {selected.error && <p role="alert">{selected.error}</p>}
          {selected.explanation?.map((message, index) => <p key={index}>{message}</p>)}
          <ol>{selected.steps.map((step, index) => <li key={index}>{step.label ?? step.token}</li>)}</ol>
          {selected.status === "ok" && <dl>{scoreRefs.map(ref => (
            <div key={ref.key}><dt>{ref.label} · {ref.partition}</dt><dd>{score(selected.scores[ref.key])}</dd></div>
          ))}</dl>}
          {selected.params && <Settings params={selected.params} />}
          {selected.choices?.length ? <details>
            <summary>Choices recorded by the engine</summary>
            {selected.choices.map(({ operator, params }, index) => (
              <div key={index}><code>{operator}</code><Settings params={params} /></div>
            ))}
          </details> : null}
        </article>
      )}
      {view === "Trials" && selected && <Trials key={selected.id} searches={selected.searches ?? []} />}
      {(view === "Variants" || view === "Failures") && (
        <div className="n4project-scroll">
          <table aria-label={view}>
            <thead><tr>
              <th>Variant</th><th>Status</th>
              {scoreRefs.map(ref => <th key={ref.key}>{ref.label} · {ref.partition}</th>)}
              <th aria-sort={order === "asc" ? "ascending" : order === "desc" ? "descending" : "none"}>
                <button type="button" onClick={() => setOrder(order === "asc" ? "desc" : "asc")}>Time (ms)</button>
              </th>
            </tr></thead>
            <tbody>{ordered.map(variant => (
              <tr key={variant.id}>
                <th scope="row"><button type="button" aria-pressed={variant.id === selectedId}
                  onClick={() => { onSelect(runId, variant.id); setView("Explain"); }}>{chainLabel(variant)}</button></th>
                <td>{variant.status}{variant.error && <p>{variant.error}</p>}</td>
                {scoreRefs.map(ref => <td key={ref.key}>{variant.status === "ok" ? score(variant.scores[ref.key]) : "—"}</td>)}
                <td>{time(variant.fitTimeMs)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {view === "Compare" && (completed.length && scoreRefs.length ? (
        <div className="n4project-capsule">
          <Inspector {...inspector} localStatistics={false} chains={completed} scoreRefs={scoreRefs} />
        </div>
      ) : <p>No completed variants with a scoring context.</p>)}
    </section>
  );
}

/** Reset the active tab and trial scope when a different run opens. */
export function RunInspector(props: RunInspectorProps) {
  return <RunDetails key={props.runId} {...props} />;
}

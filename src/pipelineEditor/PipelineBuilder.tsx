import { toCanonicalPipeline } from "./document.js";
import { setParam } from "./edit.js";
import { isRecord } from "./json.js";
import { parsePipeline } from "./model.js";
import { PipelineChainEditor, type PipelineChainEditorProps } from "./PipelineChainEditor.js";
import type { PipelineChainDocument } from "./types.js";

export interface PipelineInputs {
  name: string;
  sources: readonly { id: string; label: string; detail?: string; selected: boolean }[];
  targets: readonly string[];
  target: string;
  training: string;
  holdout: string;
}

export interface PipelineRoute {
  id: string;
  label: string;
  status: "ready" | "blocked" | "unqualified";
  reason?: string;
}

/** The owner identifies an editable named selector in a transformer tuple. */
export interface PipelineColumnSelector {
  stepId: string;
  transformerIndex: number;
  label: string;
  choices: readonly string[];
}

/** A decision about this exact pair of immutable host snapshots. */
export interface PipelineReview {
  document: PipelineChainDocument;
  inputs: PipelineInputs;
  routes: readonly PipelineRoute[];
  validation: string;
  warnings?: readonly string[];
  columns?: readonly PipelineColumnSelector[];
  /** A complete replacement of one root split, proposed by the host. */
  splitChoice?: {
    index: number;
    reason: string;
    options: readonly { label: string; step: { split: unknown; [key: string]: unknown } }[];
  };
}

export interface PipelineBuilderProps extends Omit<PipelineChainEditorProps, "toolbarActions"> {
  inputs: PipelineInputs;
  review?: PipelineReview;
  checking?: boolean;
  onTarget?: (name: string) => void;
  onSource?: (sourceId: string, selected: boolean) => void;
  onCheck?: (document: PipelineChainDocument) => void;
  onExport: (route: string, document: PipelineChainDocument) => void;
  onRun?: (route: string, document: PipelineChainDocument) => void;
}

function ColumnChoices({ value, selectors, onChange, readOnly }: {
  value: PipelineChainDocument;
  selectors: readonly PipelineColumnSelector[];
  onChange: PipelineBuilderProps["onChange"];
  readOnly: boolean;
}) {
  const { items } = parsePipeline(value);
  return selectors.map(({ stepId, transformerIndex, label, choices }) => {
    const step = items.get(stepId);
    const entries = step?.kind === "step" ? step.params.transformers : undefined;
    const tuple = Array.isArray(entries) ? entries[transformerIndex] : undefined;
    const selector: unknown = Array.isArray(tuple) ? tuple[2] : undefined;
    const key = `${stepId}:${transformerIndex}`;
    if (!Array.isArray(entries) || !Array.isArray(tuple) || !Array.isArray(selector)
      || !selector.every(name => typeof name === "string")) {
      return <p key={key}>{label} · Named column selection unavailable</p>;
    }
    const selected: string[] = selector;
    const toggle = (name: string, checked: boolean) => {
      const updated = [...tuple];
      updated[2] = checked ? [...selected, name] : selected.filter(item => item !== name);
      const next = entries.map((entry, index) => index === transformerIndex ? updated : entry);
      onChange(setParam(value, stepId, "transformers", next).document);
    };
    return (
      <fieldset key={key} disabled={readOnly} className="n4pipeline-row">
        <legend>{label}</legend>
        {[...new Set([...choices, ...selected])].map(name => (
          <label key={name}>
            <input type="checkbox" checked={selected.includes(name)}
              onChange={event => toggle(name, event.currentTarget.checked)} />
            {name}{!choices.includes(name) && " (unavailable)"}
          </label>
        ))}
      </fieldset>
    );
  });
}

/** Visual chain, dataset context and host review. No automatic split or route substitution. */
export function PipelineBuilder({
  inputs, review, checking, onTarget, onSource, onCheck, onExport, onRun, ...editor
}: PipelineBuilderProps) {
  const { value, onChange } = editor;
  const current = !checking && review?.document === value && review.inputs === inputs ? review : undefined;
  const choice = current?.splitChoice;
  const original = choice && value.pipeline[choice.index];
  const canReplace = isRecord(original) && Object.hasOwn(original, "split");
  const readOnly = Boolean(editor.readOnly || checking);

  return (
    <section className="n4pipeline" aria-label="Pipeline builder" aria-busy={checking}>
      <div className="n4pipeline-row">
        <strong>{inputs.name}</strong>
        <label>Target{" "}
          <select value={inputs.target} disabled={readOnly || !onTarget}
            onChange={event => onTarget?.(event.currentTarget.value)}>
            {!inputs.targets.includes(inputs.target) &&
              <option value={inputs.target} disabled>{inputs.target || "Choose a target"}</option>}
            {inputs.targets.map(name => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
        <span>Training · {inputs.training}</span>
        <span>Retained test · {inputs.holdout}</span>
      </div>
      <fieldset className="n4pipeline-row" disabled={readOnly || !onSource}>
        <legend>Sources</legend>
        {inputs.sources.map(({ id, label, detail, selected }) => (
          <label key={id}>
            <input type="checkbox" checked={selected} onChange={event => onSource?.(id, event.currentTarget.checked)} />
            {label}{id !== label && <code> {id}</code>}{detail && <small> · {detail}</small>}
          </label>
        ))}
      </fieldset>
      <PipelineChainEditor {...editor} readOnly={readOnly} inputLabel={editor.inputLabel ?? inputs.name}
        inputDetail={editor.inputDetail ?? inputs.training} outputLabel={editor.outputLabel ?? inputs.target} />
      {current?.columns?.length ? (
        <ColumnChoices value={value} selectors={current.columns} onChange={onChange} readOnly={readOnly} />
      ) : null}
      <div className="n4pipeline-review">
        <div className="n4pipeline-row">
          <strong>Validation</strong>
          <span role="status">{checking ? "Checking pipeline…" : current?.validation ?? "Unchecked"}</span>
          {onCheck && <button type="button" disabled={checking}
            onClick={() => onCheck(toCanonicalPipeline(value))}>Check pipeline</button>}
        </div>
        {current?.warnings?.map((message, index) => <p key={index}>{message}</p>)}
        {choice && (
          <div className="n4pipeline-row">
            <strong role="alert">{choice.reason}</strong>
            {choice.options.map(({ label, step }) => (
              <button type="button" key={label} disabled={readOnly || !canReplace}
                onClick={() => onChange({
                  ...value, pipeline: value.pipeline.map((item, i) => i === choice.index ? structuredClone(step) : item),
                })}>{label}</button>
            ))}
          </div>
        )}
        {!current?.routes.length && <span>No qualified route</span>}
        {current?.routes.map(route => {
          const status = choice ? "decision required" : route.status;
          const disabled = status !== "ready";
          return (
            <div key={route.id} className="n4pipeline-row" data-status={status}>
              <strong>{route.label} · {status}</strong>
              {route.reason && <span>{route.reason}</span>}
              <button type="button" disabled={disabled}
                onClick={() => onExport(route.id, toCanonicalPipeline(value))}>Export for {route.label}</button>
              {onRun && <button type="button" disabled={disabled || readOnly}
                onClick={() => onRun(route.id, toCanonicalPipeline(value))}>Run on {route.label}</button>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

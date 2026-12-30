import { useMemo } from "react";

import { isSpectraMatrix } from "../workbench/matrix.js";
import { Playground, type PlaygroundHistory, type PlaygroundProps } from "./Playground.js";
import type { PipelineStep, PlaygroundDataset, PlaygroundResult, PlaygroundRunRequest } from "./types.js";

/** Each source retains its own preparation when another source is being edited. */
export interface ProjectPreparation {
  id: string;
  label: string;
  steps: readonly PipelineStep[];
}

export interface PlaygroundProject {
  /** Change whenever the source row order or identities change. */
  revision: string;
  /** The active source, projected by the host in the order of rowIds. */
  dataset: PlaygroundDataset;
  /** Unique observation keys. Biological sample IDs may repeat. */
  rowIds: readonly string[];
  sourceId: string;
  sources: readonly ProjectPreparation[];
  target: string;
  selectedIds: readonly string[];
  training: string;
  holdout: string;
  decisions?: readonly string[];
}

export interface ProjectPlaygroundProps extends Pick<PlaygroundProps,
  "operators" | "availableViews" | "layout" | "onLayoutChange" | "defaultLayout" | "runDebounceMs" |
  "colorBy" | "onColorByChange" | "colorScheme" | "onColorSchemeChange" | "savedSelections" |
  "onSavedSelectionsChange" | "onExportSelection" | "onExportPipeline" | "headerActions"> {
  project: PlaygroundProject;
  history: PlaygroundHistory;
  /** Only report a preview for the active snapshot and latest request. */
  preview?: { project: PlaygroundProject; result: PlaygroundResult } | undefined;
  error?: string | undefined;
  running?: boolean;
  onSource: (id: string) => void;
  onTarget: (name: string) => void;
  onSteps: (sourceId: string, steps: readonly PipelineStep[]) => void;
  onSelection: (rowIds: readonly string[]) => void;
  onPreview: (project: PlaygroundProject, request: PlaygroundRunRequest) => void;
  /** A host-approved transfer. Changing any project input invalidates this approval. */
  transfer?: { project: PlaygroundProject; send: (project: PlaygroundProject) => void } | undefined;
  onReturn?: () => void;
}

function alignedAxis({ spectra, wavelengths }: PlaygroundDataset | PlaygroundResult) {
  return isSpectraMatrix(spectra)
    ? spectra.cols === wavelengths.length && spectra.rows * spectra.cols === spectra.data.length
    : spectra.every(row => row.length === wavelengths.length);
}

/** The active source and all preparation decisions share the host's undo stack. */
export function ProjectPlayground({
  project, preview, running, error, onSource, onTarget, onSteps, onSelection, onPreview, transfer, onReturn,
  ...playground
}: ProjectPlaygroundProps) {
  const { dataset, target, rowIds, selectedIds, sourceId, sources } = project;
  const source = sources.find(entry => entry.id === sourceId);
  const active = useMemo(() => {
    const chosen = dataset.targets?.find(entry => entry.name === target);
    return chosen ? { ...dataset, targets: [chosen] } : null;
  }, [dataset, target]);
  const index = useMemo(() => new Map(rowIds.map((id, row) => [id, row])), [rowIds]);
  const selection = useMemo(() => Array.from(new Set(selectedIds)).flatMap(id => index.get(id) ?? []).sort((a, b) => a - b),
    [selectedIds, index]);
  const count = isSpectraMatrix(dataset.spectra) ? dataset.spectra.rows : dataset.spectra.length;
  const validAxis = useMemo(() => alignedAxis(dataset), [dataset]);
  const aligned = validAxis && rowIds.length === count && index.size === count &&
    (!dataset.partition || dataset.partition.length === count) &&
    (!dataset.sampleIds || dataset.sampleIds.length === count) && active?.targets[0]?.values.length === count;
  const previous = preview?.project;
  const result = previous && previous.dataset === dataset && previous.revision === project.revision
    && previous.sourceId === sourceId && previous.target === target
    && previous.sources === sources && !error ? preview.result : null;
  const invalidPreview = useMemo(() => {
    if (!result) return false;
    if (!alignedAxis(result)) return true;
    const size = isSpectraMatrix(result.spectra) ? result.spectra.rows : result.spectra.length;
    return result.rows ? result.rows.length !== size || result.rows.some(row =>
      !Number.isInteger(row) || row < 0 || row >= count) : size !== count;
  }, [result, count]);
  const issue = !source ? "Source unavailable" : !active ? "Target unavailable"
    : !aligned ? "Observation IDs, axes, partitions or targets do not match the dataset"
    : invalidPreview ? "Preview rows do not match the dataset or the preview axis is invalid" : error;
  return (
    <section className="n4project" aria-label="Project playground">
      <div className="n4project-bar">
        <label>Source{" "}
          <select value={sourceId} onChange={event => onSource(event.currentTarget.value)}>
            {!source && <option disabled value={sourceId}>{sourceId}</option>}
            {sources.map(item => <option key={item.id} value={item.id}>{item.label} · {item.steps.length} steps</option>)}
          </select>
        </label>
        <label>Target{" "}
          <select value={target} onChange={event => onTarget(event.currentTarget.value)}>
            {!active && <option disabled value={target}>{target}</option>}
            {dataset.targets?.map(item => <option key={item.name} value={item.name}>
              {item.name}{item.unit && ` (${item.unit})`}
            </option>)}
          </select>
        </label>
        <span>Training · {project.training}</span>
        <span>Retained test · {project.holdout}</span>
        <button type="button" disabled={running || Boolean(issue) || transfer?.project !== project}
          onClick={() => transfer?.send(project)}>Send to pipeline</button>
        {onReturn && <button type="button" onClick={onReturn}>Back to result</button>}
      </div>
      {project.decisions?.length ? <ul>{project.decisions.map((text, i) => <li key={i}>{text}</li>)}</ul> : null}
      {issue && <p role="alert">{issue}</p>}
      {source && aligned && active && (
        <div className="n4project-capsule">
          <Playground {...playground} key={JSON.stringify([dataset.id, project.revision, sourceId, target])}
            localStatistics={false} dataset={active} result={invalidPreview ? null : result}
            status={issue ? "error" : running ? "running" : "idle"}
            pipeline={source.steps} onPipelineChange={steps => onSteps(sourceId, steps)}
            selection={selection} onSelectionChange={rows => onSelection(rows.map(row => rowIds[row]!))}
            onRunRequest={request => onPreview(project, request)} />
        </div>
      )}
    </section>
  );
}

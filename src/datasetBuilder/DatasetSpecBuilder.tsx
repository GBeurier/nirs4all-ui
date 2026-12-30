import type { DragEvent } from "react";

import { OwnerProposalList, type OwnerProposalListProps } from "./OwnerProposalList.js";

export interface DatasetPartitionPreview {
  id: string;
  count: number;
  sources: readonly {
    id: string;
    shape: readonly number[];
    unit?: string | null;
    signal?: string | null;
    /** Axis endpoints in owner order, including descending axes. */
    axis?: readonly [string, string];
  }[];
  targets: readonly string[];
  /** A host-selected excerpt in loaded order, with the original identity column name. */
  sampleIds?: { column: string; values: readonly string[] };
}

export interface DatasetSpecLoad {
  /** The input selection and exact draft submitted to the owner together. */
  inputId: string;
  text: string;
  partitions: readonly DatasetPartitionPreview[];
  warnings?: readonly string[];
}

export type DatasetSpecState =
  | { status: "idle" | "checking" }
  | { status: "error"; message: string }
  | { status: "loaded"; load: DatasetSpecLoad };

export interface DatasetSpecBuilderProps {
  /** Change on each selection, even for files with identical names. */
  inputId: string;
  files: readonly string[];
  /** Optional file picker hint supplied by the host. */
  accept?: string;
  proposal?: string;
  decisions?: OwnerProposalListProps;
  text: string;
  state: DatasetSpecState;
  onFiles: (files: readonly File[]) => void;
  onClear: () => void;
  onEdit: (text: string) => void;
  onCheck: (text: string) => void;
  onSave: (text: string) => void;
}

function PartitionPreview({ partition }: { partition: DatasetPartitionPreview }) {
  const { id, count, sources, targets, sampleIds } = partition;
  return (
    <li className="n4spec-partition">
      <strong>{id} · {count} {count === 1 ? "sample" : "samples"}</strong>
      <div>
        {sources.map(source => (
          <div key={source.id}>
            {source.id} · {source.shape.join(" × ")}
            {source.axis && ` · ${source.axis[0]} → ${source.axis[1]}`}
            {source.unit && ` ${source.unit}`}{source.signal && ` · ${source.signal}`}
          </div>
        ))}
        {sampleIds && <small>{sampleIds.column} · {sampleIds.values.join(", ")}
          {sampleIds.values.length < count && " …"}</small>}
      </div>
      <span>{targets.length ? `Predict ${targets.join(", ")}` : "No target"}</span>
    </li>
  );
}

/** Controlled DatasetSpec editor. Only the host reads files, checks the draft and saves JSON. */
export function DatasetSpecBuilder({
  inputId, files, accept, proposal, decisions, text, state, onFiles, onClear, onEdit, onCheck, onSave,
}: DatasetSpecBuilderProps) {
  const busy = state.status === "checking";
  const loaded = state.status === "loaded" && state.load.inputId === inputId && state.load.text === text
    && state.load.partitions.length > 0 ? state.load : undefined;
  const drop = (event: DragEvent) => {
    event.preventDefault();
    if (!busy && event.dataTransfer.files.length) onFiles(Array.from(event.dataTransfer.files));
  };

  return (
    <section className="n4spec" aria-label="Dataset specification" aria-busy={busy}>
      {files.length === 0 ? (
        <label className="n4spec-drop" onDragOver={event => event.preventDefault()} onDrop={drop}>
          <strong>Drop files here or choose files</strong>
          <span>Include measurements, targets and sample information together.</span>
          <input type="file" multiple accept={accept} disabled={busy} onChange={event => {
            const selected = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = "";
            if (selected.length) onFiles(selected);
          }} />
        </label>
      ) : (
        <>
          <div className="n4spec-row">
            <strong>{files.length} {files.length === 1 ? "file" : "files"} received</strong>
            <button type="button" onClick={onClear}>Clear the list</button>
          </div>
          <ul className="n4spec-files">{files.slice(0, 8).map((name, i) => <li key={i}>{name}</li>)}
            {files.length > 8 && <li>and {files.length - 8} more</li>}</ul>
          {decisions && <details>
            <summary>Owner proposals ({decisions.proposals.length})</summary>
            {text !== proposal && <p>Restore the proposal to change these decisions.</p>}
            <OwnerProposalList {...decisions} busy={busy || text !== proposal || decisions.busy === true} />
          </details>}
          <div role="status">
            {busy ? "Reading files…" : loaded ? (
              <>
                <ul className="n4spec-preview">{loaded.partitions.map(partition =>
                  <PartitionPreview key={partition.id} partition={partition} />)}</ul>
                {loaded.warnings?.map((message, index) => <p key={index}>{message}</p>)}
              </>
            ) : state.status !== "error" && "Check the specification to update the preview."}
          </div>
          {proposal !== undefined && (
            <>
              <label>DatasetSpec · JSON
                <textarea spellCheck={false} disabled={busy} value={text}
                  onChange={event => onEdit(event.currentTarget.value)} />
              </label>
              <div className="n4spec-row">
                <button type="button" disabled={busy || !text.trim()} onClick={() => onCheck(text)}>Check specification</button>
                <button type="button" disabled={busy || text === proposal} onClick={() => onEdit(proposal)}>Restore proposal</button>
                <button type="button" disabled={!loaded} onClick={() => onSave(text)}>Save JSON</button>
              </div>
            </>
          )}
        </>
      )}
      {state.status === "error" && <div role="alert">{state.message}</div>}
    </section>
  );
}

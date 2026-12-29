import { useEffect, useRef, useState } from "react";

import { N4aInspector, type N4aArtifactPreview, type N4aInspectionView, type N4aPreviewState, type N4aSection } from "../../../src/n4aInspector/index.js";

/*
 * SYNTHETIC PRESENTATION FIXTURE. Nothing below comes from reading a file: it is a
 * hand-written N4aInspectionView used to show the component's states in the
 * showroom. Real hosts read the file, have Core verify its storage and project the
 * result with `projectN4aInspection`; previews come from the owners on request.
 * Schema identifiers follow the real contracts so the example does not teach invalid
 * ones; ids, hashes, sizes, statuses and values are invented for presentation, and
 * `acme.instrument` is a deliberately unknown (opaque) owner.
 */

/** Same-site, independently bundled host that inspects a real local file. */
export const N4A_LOCAL_HOST_HREF = "./n4a-inspector/index.html";
const RECORD_ONLY = "Synthetic example: the owner validated its IO record only; semantic fingerprint and links are not assessed.";

const hash = (seed: string) => seed.repeat(64).slice(0, 64);
const WHEAT = "dataset:wheat-protein-nir/calibration-2025/v3";

const FIXTURE: N4aInspectionView = {
  fileName: "synthetic-fixture-wheat-protein.n4a",
  byteLength: "48213377",
  containerId: "container:synthetic-fixture-0001",
  schema: "nirs4all.n4a.container.v1",
  schemaVersion: 1,
  minimumReaderVersion: 1,
  physicalProfile: "zip-stored.v1",
  containerSha256: hash("3f9a"),
  manifestSha256: hash("b7c1"),
  storageStatus: "verified",
  executability: "not_evaluated",
  semantics: { fixture: "synthetic presentation data", artifacts: 7 },
  trainingView: { target: "protein", unit: "%" },
  requiredFeatures: [],
  artifacts: [
    {
      id: WHEAT, kind: "dataset", owner: "nirs4all-io", contentType: "nirs4all.dataset.v2", contentVersion: 2,
      identity: { name: "Wheat NIR (synthetic)", samples: 240, channels: 700 }, section: "data", storage: "embedded",
      rootMember: "artifacts/wheat/dataset.json", memberPaths: ["artifacts/wheat/dataset.json", "artifacts/wheat/spectra.npy"],
      byteLength: "46137344", rootSha256: hash("a1"), requirements: null, contentStatus: "validated", contentDetail: RECORD_ONLY,
    },
    {
      id: "dataset:harvest-2025", kind: "dataset", owner: "nirs4all-io", contentType: "nirs4all.dataset.v2", contentVersion: 2,
      identity: { name: "Harvest 2025 (synthetic)" }, section: "data", storage: "reference", rootMember: null, memberPaths: [],
      byteLength: "0", rootSha256: null, requirements: null, contentStatus: "unresolved", contentDetail: "Declared by identity only; samples are not embedded.",
    },
    {
      id: "recipe:snv-sg-pls", kind: "recipe", owner: "dag-ml", contentType: "dagml.graph_spec", contentVersion: 1,
      identity: { name: "SNV · Savitzky–Golay · PLS" }, section: "pipelines", storage: "embedded",
      rootMember: "artifacts/recipe/recipe.json", memberPaths: ["artifacts/recipe/recipe.json"], byteLength: "4096",
      rootSha256: hash("c2"), requirements: WHEAT, contentStatus: "not_evaluated", contentDetail: null,
    },
    {
      id: "result:oof-cv", kind: "result", owner: "dag-ml", contentType: "dagml.training_outcome", contentVersion: 2,
      identity: { protocol: "5-fold CV" }, section: "results", storage: "embedded",
      rootMember: "artifacts/result/result.json", memberPaths: ["artifacts/result/result.json"], byteLength: "18800",
      rootSha256: hash("d3"), requirements: null, contentStatus: "validated", contentDetail: RECORD_ONLY,
    },
    {
      id: "result:holdout", kind: "result", owner: "dag-ml", contentType: "dagml.score_set", contentVersion: 2,
      identity: { protocol: "holdout" }, section: "results", storage: "embedded",
      rootMember: "artifacts/holdout/result.json", memberPaths: ["artifacts/holdout/result.json"], byteLength: "2100",
      rootSha256: hash("e4"), requirements: null, contentStatus: "refused", contentDetail: "The run was interrupted: fold 4 has no scores.",
    },
    {
      id: "model:pls-predictor", kind: "model", owner: "dag-ml", contentType: "dagml.portable_predictor_package", contentVersion: 2,
      identity: { estimator: "PLSRegression", components: 8 }, section: "models", storage: "embedded",
      rootMember: "artifacts/model/package.json", memberPaths: ["artifacts/model/package.json"], byteLength: "2048000",
      rootSha256: hash("f5"), requirements: "recipe:snv-sg-pls", contentStatus: "validated", contentDetail: RECORD_ONLY,
    },
    {
      id: "vendor:acme-calibration-blob", kind: "attachment", owner: "acme.instrument", contentType: "acme.blob", contentVersion: 3,
      identity: { note: "unknown owner example" }, section: "other", storage: "embedded", rootMember: "artifacts/acme/blob.bin", memberPaths: ["artifacts/acme/blob.bin"],
      byteLength: "1937", rootSha256: hash("07"), requirements: null, contentStatus: "opaque", contentDetail: null,
    },
  ],
  members: [
    { path: "manifest.json", byteLength: "6144", sha256: hash("b7c1") },
    { path: "artifacts/wheat/dataset.json", byteLength: "8192", sha256: hash("a1") },
    { path: "artifacts/wheat/spectra.npy", byteLength: "46129152", sha256: hash("a2") },
    { path: "artifacts/recipe/recipe.json", byteLength: "4096", sha256: hash("c2") },
    { path: "artifacts/result/result.json", byteLength: "18800", sha256: hash("d3") },
    { path: "artifacts/holdout/result.json", byteLength: "2100", sha256: hash("e4") },
    { path: "artifacts/model/package.json", byteLength: "2048000", sha256: hash("f5") },
    { path: "artifacts/acme/blob.bin", byteLength: "1937", sha256: hash("07") },
  ],
  links: [
    { id: "link:recipe-uses-data", owner: "dag-ml", relation: "uses_dataset", source: "recipe:snv-sg-pls", target: WHEAT },
    { id: "link:model-from-recipe", owner: "dag-ml", relation: "fitted_from", source: "model:pls-predictor", target: "recipe:snv-sg-pls" },
    { id: "link:result-of-model", owner: "dag-ml", relation: "evaluates", source: "result:oof-cv", target: "model:pls-predictor" },
  ],
  entrypoints: [
    { id: "entry:predict", owner: "dag-ml", operation: "predict", rootArtifact: "model:pls-predictor", inputArtifacts: [WHEAT], requiredFeatures: [], requirements: null },
  ],
  counts: { overview: 7, data: 2, pipelines: 1, results: 2, models: 1, other: 1, files: 8 },
  embeddedCount: 6,
  referenceCount: 1,
  manifestText: '{\n  "schema": "nirs4all.n4a.container.v1",\n  "schema_version": 1,\n  "note": "synthetic presentation fixture"\n}\n',
};

// Synthetic 700-channel signals on a channel-index axis (no wavelengths are claimed).
const AXIS = Array.from({ length: 700 }, (_, i) => i);
const SERIES = ["S001", "S002", "S003", "S004", "S005"].map((id, k) => ({
  id,
  label: `synthetic sample ${k + 1}`,
  values: AXIS.map((i) => (k === 2 && i >= 410 && i < 418 ? null : Number((0.4 + 0.25 * Math.sin(i / 70 + k * 0.4) + 0.12 * Math.exp(-((i - 520) ** 2) / 900) + k * 0.03).toFixed(4)))),
}));

const PREVIEWS: Readonly<Record<string, N4aArtifactPreview>> = {
  [WHEAT]: {
    artifactId: WHEAT, kind: "dataset", title: "Wheat NIR (synthetic)", status: "validated",
    detail: "Synthetic presentation preview: 5 of 240 samples are drawn.",
    fields: [{ label: "Samples", value: "240" }, { label: "Channels", value: "700" }, { label: "Target", value: "protein (%)" }],
    tables: [{ title: "Sample metadata", columns: ["Sample", "Protein (%)", "Partition"], rows: [["S001", 12.41, "train"], ["S002", 13.02, "train"], ["S003", null, "test"]], totalRows: 240 }],
    spectra: [{ title: "Raw signal (synthetic)", axis: AXIS, axisUnit: "", axisLabel: "Channel index", yLabel: "Signal", series: SERIES, totalSamples: 240 }],
  },
  "recipe:snv-sg-pls": {
    artifactId: "recipe:snv-sg-pls", kind: "pipeline", title: "SNV · Savitzky–Golay · PLS", status: "validated",
    detail: "Stored recipe parameters. Nothing is compiled, fitted or predicted.",
    fields: [],
    tables: [{ title: "Stored parameters", columns: ["Step", "Parameters"], rows: [["SNV", "ddof = 0"], ["Savitzky–Golay", "window = 11 · order = 2 · derivative = 1"], ["PLS", "components = 8"]] }],
    graph: {
      name: "SNV · SG · PLS",
      nodes: [{ id: "source", kind: "source", label: "Wheat NIR" }, { id: "snv", kind: "transform", label: "SNV" }, { id: "sg", kind: "transform", label: "Savitzky–Golay" }, { id: "pls", kind: "model", label: "PLS" }],
      edges: [{ source: "source", target: "snv", kind: "data" }, { source: "snv", target: "sg", kind: "data" }, { source: "sg", target: "pls", kind: "data" }],
    },
  },
  "result:oof-cv": {
    artifactId: "result:oof-cv", kind: "result", title: "PLS cross-validation (synthetic)", status: "validated",
    detail: "Recorded owner scores; no metric is recomputed.",
    fields: [],
    tables: [{ title: "Recorded scores", columns: ["Metric", "Value", "Scope"], rows: [["RMSE", 0.42, "protein · OOF"], ["R²", 0.91, "protein · OOF"]] }],
    inspector: {
      chains: [
        { id: "pls", label: "SNV › SG › PLS", model: "PLSRegression", modelFamily: "PLS", task: "regression", dataset: "wheat", steps: [{ token: "snv", role: "preprocess" }, { token: "savgol", role: "preprocess" }, { token: "pls", role: "model" }], params: { n_components: 8 }, scores: { rmse_cv: 0.42 }, foldScores: { rmse_cv: [0.4, 0.44, 0.41, 0.43, 0.42] } },
        { id: "ridge", label: "SNV › Ridge", model: "Ridge", modelFamily: "Linear", task: "regression", dataset: "wheat", steps: [{ token: "snv", role: "preprocess" }, { token: "ridge", role: "model" }], params: { alpha: 1 }, scores: { rmse_cv: 0.51 }, foldScores: { rmse_cv: [0.5, 0.53, 0.49, 0.52, 0.51] } },
      ],
      scoreRefs: [{ key: "rmse_cv", label: "RMSE · CV", metric: "rmse", partition: "validation", protocol: "cv", lowerIsBetter: true }],
      unavailablePredictions: { pls: "Sample predictions are not stored in this container.", ridge: "Sample predictions are not stored in this container." },
    },
  },
  "model:pls-predictor": {
    artifactId: "model:pls-predictor", kind: "model", title: "Portable predictor package (synthetic)", status: "validated",
    detail: "Declared package fields only. Inspection does not load, restore or run the predictor.",
    fields: [{ label: "Inputs", value: "700 channels" }, { label: "Target", value: "protein (%)" }, { label: "Components", value: "8" }],
    tables: [],
  },
};

/**
 * Showroom host for the N4A Inspector. It owns section, selection and previews; "Load
 * preview" answers asynchronously from the synthetic fixtures above (one deliberately fails).
 */
export function N4aInspectorDemo() {
  const [variant, setVariant] = useState<"explorer" | "compact">("explorer");
  const [open, setOpen] = useState(true);
  const [section, setSection] = useState<N4aSection>("overview");
  const [selected, setSelected] = useState<string | null>(null);
  const [previews, setPreviews] = useState<Record<string, N4aPreviewState>>({});
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((timer) => window.clearTimeout(timer)), []);

  const requestPreview = (id: string) => {
    setPreviews((current) => ({ ...current, [id]: { status: "loading" } }));
    timers.current.push(
      window.setTimeout(() => {
        const preview = PREVIEWS[id];
        setPreviews((current) => ({
          ...current,
          [id]: preview ? { status: "ready", preview } : { status: "error", message: "This synthetic fixture has no preview for this artifact." },
        }));
      }, 450),
    );
  };

  const reset = () => {
    setSection("overview");
    setSelected(null);
    setPreviews({});
  };

  const source = (
    <button
      type="button"
      className="n4wb-btn n4wb-btn-outline"
      onClick={() => {
        reset();
        setOpen((value) => !value);
      }}
    >
      {open ? "Clear fixture" : "Show synthetic fixture"}
    </button>
  );

  return (
    <div className="wb-showcase">
      <div className="wb-showcase-bar">
        <div className="filter-bar" role="tablist" aria-label="Presentation">
          {(["explorer", "compact"] as const).map((id) => (
            <button key={id} type="button" role="tab" aria-selected={variant === id} className={`filter-chip ${variant === id ? "is-active" : ""}`} onClick={() => setVariant(id)}>
              {id === "explorer" ? "Explorer" : "Compact"}
            </button>
          ))}
        </div>
        <code className="wb-showcase-entry">{'import { N4aInspector } from "nirs4all-ui/n4aInspector";'}</code>
        <span className="wb-showcase-grow" />
        <a className="filter-chip is-active" href={N4A_LOCAL_HOST_HREF}>
          Inspect a local .n4a file
        </a>
      </div>
      <p className="wb-showcase-entry" role="note">
        Below: a synthetic presentation fixture — no file is read and its statuses are invented. To inspect a real file, use “Inspect a local .n4a
        file”: that host opens the file, lets Core verify its storage and passes the projected view to this same component.
      </p>
      <div style={variant === "explorer" ? { height: "min(860px, calc(100vh - 140px))", minHeight: 560 } : { maxWidth: 560 }}>
        <N4aInspector
          variant={variant}
          inspection={open ? FIXTURE : null}
          phase={open ? "ready" : "idle"}
          sourceSlot={source}
          section={section}
          onSectionChange={setSection}
          selectedArtifactId={selected}
          onSelectArtifact={(id) => {
            setSelected(id);
            if (variant === "compact") {
              const artifact = FIXTURE.artifacts.find((candidate) => candidate.id === id);
              if (artifact) setSection(artifact.section);
              setVariant("explorer");
            }
          }}
          previews={previews}
          onRequestPreview={requestPreview}
        />
      </div>
    </div>
  );
}

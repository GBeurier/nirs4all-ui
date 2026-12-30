# nirs4all-ui

Shared React UI components, visual assets, default styles, brand generators,
and pure TypeScript view-model helpers used by nirs4all Studio, the standalone
web/WASM client, and custom NIRS4ALL app hosts.

This package intentionally keeps components presentational and keeps the
framework-free helpers free of hooks, API clients, filesystem access, browser
globals, or backend/runtime execution. Hosts own app state, routing, data
fetching, and icons; this package owns shared display contracts and reusable
UI surfaces. It also ships the reusable graphical system for the ecosystem:
brand manifests, generated SVG marks, default CSS tokens, and the shared NIR
spectra motion asset.

`N4aExportSelection` from `nirs4all-ui/components` is a controlled checklist
for choosing archive content. Pass `options`, selected IDs in `value`, and
`onChange`; the host resolves selected payloads and writes the Core container.
Disabled options and an in-progress fieldset are supported without package IO.

## Project preparation and run inspection

`ProjectPlayground` from `nirs4all-ui/playground` binds the existing spectral
workbench to a host project. Supply immutable source preparations, a selected
source and target, and unique `rowIds` in the order of the active dataset.
Use observation keys for repeated samples. Preserve the original sample IDs
and partition labels on the dataset. Change `revision` whenever rows change.
Handle source, target, step and selection edits in the host and use the same
project history for undo and redo. Retain all other source preparations.

The host executes previews and discards superseded requests. Pass the original
project snapshot with each result. A reordered, filtered or augmented result
needs an explicit row mapping. Transfer requires the current immutable project
reference and a host callback. Host-approved transfers carry the full project.

`RunInspector` from `nirs4all-ui/inspector` opens Explain for the selected
variant. The host supplies recorded choices, durations, fold and final search
trials, explanations and failures. Give each run and variant a stable ID.
Keep test scores and predictions private until explicitly opened by the host.
Pass only authorized scoring contexts and predictions. The Compare view uses
the original Inspector with owner scores for completed variants. Keep, edit a
copy and explore actions report the run and variant IDs to the host.

React hosts import `nirs4all-ui/assets/workbench.css` and
`nirs4all-ui/assets/chains.css`. Vanilla hosts use `mountProjectPlayground`
and `mountRunInspector` from `nirs4all-ui/browser` with its browser stylesheet.

## Pipeline builder

Use `PipelineBuilder` from `nirs4all-ui/pipelineEditor` with
`nirs4all-ui/assets/pipelineEditor.css`, or `mountPipelineBuilder` from
`nirs4all-ui/browser` with the browser stylesheet. It includes the visual chain
editor, its catalog, keyboard controls, sweeps and host-managed history.

Keep `value` and `inputs` as immutable snapshots. Source and target controls
report identifiers to the host, which resolves the dataset and updates the
recipe together. Provide `review.document` and `review.inputs` as the same
object references that were checked. Editing either snapshot invalidates
that review. Supply route support and reasons from the host, including any
groups shared with the retained test set. Only ready routes offer actions.

Use `splitChoice` for an explicit decision about a root split. Each choice
replaces that step alone with the complete host-proposed step and requires a
fresh review. To edit named column lists, supply `columns` with the step ID
from `itemIdAt`, its transformer tuple index and available names. Numeric
selectors remain in the chain editor. Check, export and run callbacks receive
a canonical copy with bypassed steps removed. The host owns translation to
the selected runtime, execution and file handling.

## DatasetSpec editor

Use `DatasetSpecBuilder` from `nirs4all-ui/datasetBuilder` with
`nirs4all-ui/assets/datasetSpecBuilder.css`, or `mountDatasetSpecBuilder` from
`nirs4all-ui/browser` with the browser stylesheet. The host keeps the original
files, reads their bytes and handles saving.

On `onFiles`, assign a new `inputId`, supply the file names and set
`state.status` to `checking`. Ask IO for a proposal. Supply its JSON as
`proposal` and `text`, and optionally pass `decisions` for `OwnerProposalList`.
On `onEdit`, replace `text` and set the state to `idle`. This includes restoring
the proposal. On initial load and `onCheck`, have IO validate and materialize
the selected files with that exact text. Return either an error message or a
`loaded` state with the original input ID, checked text and partitions in owner
order. Keep source dimensions, units, targets and identity excerpts aligned.
Discard superseded requests, including after `onClear`. Saving requires a
nonempty load matching both the current input ID and text.

## Node settings

Use `describeMethodNodes(manifest)` from `nirs4all-ui/nodeRegistry` to build one
entry per declared Methods node. Pass the same `nodes` array and `reference` to
`NodePicker` and `NodeSettings` from `nirs4all-ui/components`. Import
`nirs4all-ui/assets/nodeSettings.css` for the default layout. Vanilla hosts
can use `mountNodePicker` and `mountNodeSettings` from `nirs4all-ui/browser`.
Remount the panel when switching between steps of the same kind.

The picker calls `onPick(reference)`. The panel reads explicit overrides from
`values` and calls `onEdit(name, value)` for a single change. Delete that key
when the value is `undefined` to restore the owner default. Keep other keys,
including unknown settings. Set the React key to the step ID when switching
between steps of the same kind to discard unfinished drafts.

Hosts can supply additional signature descriptions and aliases. Only supply
aliases with matching parameter contracts. The original recipe reference stays
with the host. Ambiguous names, missing descriptions and absent host evidence
leave a route unqualified. Hosts provide `qualification` for the current route,
validate complete settings and handle opaque objects such as callables.

## Domains

| Domain | Export | What it owns |
| --- | --- | --- |
| `score` | `nirs4all-ui/score` | Metric-key normalization, metric catalog helpers, direction-aware score parsing, comparison, and formatting. |
| `runtime` | `nirs4all-ui/runtime` | Runtime/result status display tokens, busy-state predicates, progress projection, engine metadata summaries, diagnostics, and native-result affordances. |
| `ranking` | `nirs4all-ui/ranking` | Presentational native ranking, paired relative-gain, adjusted mixed-effects and surrogate fANOVA views. Hosts supply versioned artifacts and optional Plotly rendering; exact values, declared references/domains and diagnostics remain available in HTML tables. No model fitting or importance computation runs in these views. |
| `multimodal` | `nirs4all-ui/multimodal` | Controlled multisource / multimodal fusion teaching workbench: case selector, per-source spectra on their own axes, genetic dosage table, image gallery with linked sample selection, identity-matching report, per-source preprocessing editor, strategy explanations with a branch-and-merge recipe view (reusing `dag`), shared validation protocol, run/cancel/progress, and owner-scored OOF/held-out comparison (reusing `viz`). Hosts own loading, IO, worker execution and downloads; styles at `nirs4all-ui/assets/multimodal.css`. |
| `pipelineEditor` | `nirs4all-ui/pipelineEditor` | `PipelineChainEditor`: a rack-style editor for canonical nirs4all pipelines. Steps are cells on a left-to-right signal wire, branches and alternatives are parallel lanes that split and join, generators and finetuning read on the cells, and a device strip edits the selected step. Controlled (document in, document out) over a host-supplied operator catalogue; edits are applied to the pipeline JSON in place so unmodelled constructs survive. Pure view model exported (`parsePipeline`, `layoutChain`, edit operations); styles at `nirs4all-ui/assets/pipelineEditor.css`. Trial status: not yet adopted by a host. |
| `conformal` | `nirs4all-ui/conformal` | Validation and pure view-model projection for native nirs4all `CalibratedRunResult.to_dict()` and `ConformalMetricSet.to_dict()` payloads, guarantee-status badges, calibration replay provenance, coverage options, per-sample prediction interval rows, materialized interval summaries, and empirical metric rows. |
| `robustness` | `nirs4all-ui/robustness` | Validation and compact card view-models for nirs4all robustness `summary.json` artifacts, optional conformal guarantee badge projection, plus fallback and registry-derived mode/scenario/distribution vocabulary and form validation aligned with the Python keyword registry. |
| `keywordRegistry` | `nirs4all-ui/keywordRegistry` | Metadata-only validation, indexing, id/path/token/alias resolution, value-option extraction, form-field projection, ordered form-section grouping, optimizer-persistence field grouping, and workspace prediction publication contract projection for the exported full Python nirs4all keyword/effect registry. |
| `nodeRegistry` | `nirs4all-ui/nodeRegistry` | `projectN4mManifest`: projects the n4m method manifest (`n4m_cli --manifest-json`) into typed pipeline-editor node definitions — role → node type, typed parameters (bounds, choices, unset defaults), required fit inputs, `n4m:<method_id>` operator token. |
| `tuning` | `nirs4all-ui/tuning` | Validation and pure view-model projection for native nirs4all `TuningResult.to_dict()` payloads, lightweight `TuningResult.summary_artifact()` / `nirs4all.tuning.summary` cards, and pre-execution `nirs4all.tuning.ordered_search_space` artifacts for Studio/Web forms without optimizer logic. |
| `dataset` | `nirs4all-ui/dataset` | Dataset preview contracts, counts, split summaries, spectral ranges, task labels, badges, and stats. |
| `components` | `nirs4all-ui/components` | Stateless React components that render shared runtime, diagnostic, and metric affordances. |
| `viz` | `nirs4all-ui/viz` | Dependency-free scientific SVG charts. Each chart provides a data-derived accessible description and accepts a `description` override for localized or domain-specific wording. Hosts supply computed values and retain analysis/execution. `SpectralImportanceChart` accepts optional `bands`/`bandsLabel` to overlay reference absorption bands; `bandFocus="important"` (default `"all"`) keeps only the bands overlapping regions whose strength (\|value\| / strongest \|value\|) is at least `bandImportanceThreshold` (default 0.5), labels them with their short assignment and lists each important region's candidate bands in the summary and band table (`importantBandsLabel` captions them; overlap is a candidate assignment, not evidence of chemical causation; the pure `bandsForImportantRegions` helper is exported); `referenceBandsForAxis(unit, min, max)` maps the static, literature-cited `NIR_REFERENCE_BANDS` catalog (approximate, matrix-dependent windows) to nm, µm or cm⁻¹ axes and returns no bands for feature indices or unknown units. |
| `dag` | `nirs4all-ui/dag` | Interactive compiled-DAG explorer (layered layout, pan/zoom, culling/LOD, collapsible clusters) plus the pure engine and a `fromCompiledGraph` adapter for a serialized DAG-ML graph/plan. |
| `chains` | `nirs4all-ui/chains` | Chain-effect explorer over a corpus of scored pipelines: per-node influence ranking, position (early/mid/late) and predecessor×successor order effects, and with/without distribution shift, with per-dataset rank/z normalization. Pure engine + charts + interactive explorer, plus a `parseChainEffectAnalysis` adapter for the serialized `dag-ml` artifact. |
| `workbench` | `nirs4all-ui/workbench` | Shared interactive-analysis kit behind the capsules: selection algebra (click / box / lasso, Shift add · Alt subtract · Ctrl toggle), color-by resolution, canvas views (`SpectraView` lines / bands / density, `ScatterView`, `DistributionView`, `ProfileView`) on a layered `CanvasPlot`, view grid with layout presets, panel chrome, virtual table, capsule-scoped shortcuts. |
| `playground` | `nirs4all-ui/playground` | The **Playground capsule**: dataset exploration and live operator chains (pipeline timeline with preview cursor, operator picker, linked spectra / scores / target / T²–Q / loadings / r(λ) / folds / replicates / samples views, selection drawer). The host executes `PlaygroundRunRequest`s and returns `PlaygroundResult`s. |
| `n4aInspector` | `nirs4all-ui/n4aInspector` | Read-only explorer and compact view of a Core-verified `.n4a` container. Hosts supply verified inventories and requested previews. Import `assets/workbench.css` and `assets/n4a-inspector.css`. |
| `inspector` | `nirs4all-ui/inspector` | The **Inspector capsule**: rank and dissect trained chains (leaderboard with ☆ compare, score landscape, pivot heatmap, generalization, hyper-parameters, step effects, parity, residuals, fold stability, confusion, hard samples, chain details with step diff). The host supplies chains, score references and on-demand predictions. |
| `lab` | `nirs4all-ui/lab` | Quality/lab decision, sample lifecycle, health, model report, worklist, and budget display contracts plus presentational components. |
| `datasetBuilder` | `nirs4all-ui/datasetBuilder` | Multisource dataset-builder wizard components and pure dataset-config helpers. |
| `brand` | `nirs4all-ui/brand` | Ecosystem brand definitions, stable asset paths, palettes, and deterministic SVG generators. |
| `styles` | `nirs4all-ui/styles` | Default theme tokens, CSS/motion asset manifests, and CSS variable helpers. |
| `browser` | `nirs4all-ui/browser` | Self-contained mounts for vanilla hosts include the dataset preview, spectra explorer, owner proposals, package graph, method comparisons and read-only N4A inspector. React is bundled in this separate entry. |
| `assets` | `nirs4all-ui/assets/*` | Package logo kit, ecosystem brand SVGs, default CSS, dataset-builder CSS, quality/lab theme CSS, and animated NIR spectra asset. |

The root export also exposes namespace barrels:

```ts
import { brand, chains, conformal, dag, inspector, playground, workbench, dataset, datasetBuilder, keywordRegistry, lab, nodeRegistry, robustness, runtime, score, styles, tuning } from "nirs4all-ui";
```

Prefer domain imports when a consumer only needs one area:

```ts
import { canonicalMetricKey, formatMetricValue } from "nirs4all-ui/score";
import { buildDatasetPreview } from "nirs4all-ui/dataset";
import { buildRuntimeResultStatusView } from "nirs4all-ui/runtime";
import { createConformalGuaranteeView, getCalibrationReplaySource, parseCalibratedRunResultArtifact } from "nirs4all-ui/conformal";
import { createRobustnessGuaranteeView, createRobustnessSummaryCards, getRobustnessSpectralReplay, parseRobustnessSummaryArtifact, validateRobustnessScenarioDraft } from "nirs4all-ui/robustness";
import { createKeywordRegistryFieldViews, createKeywordRegistryWorkspacePredictionPublicationContract, parseKeywordRegistryDocument } from "nirs4all-ui/keywordRegistry";
import { projectN4mManifest } from "nirs4all-ui/nodeRegistry";
import { createTuningSearchSpacePreview, createTuningStudySummary, createTuningSummaryCard, createTuningTrialRows, parseOrderedTuningSearchSpaceArtifact, parseTuningResultArtifact, parseTuningSummaryArtifact } from "nirs4all-ui/tuning";
import { DatasetBuilder, MultimodalDatasetBuilder } from "nirs4all-ui/datasetBuilder";
import { Playground } from "nirs4all-ui/playground";
import { Inspector } from "nirs4all-ui/inspector";
import { SpectraView, ScatterView, combineSelection } from "nirs4all-ui/workbench";
import { DagGraphView, fromCompiledGraph } from "nirs4all-ui/dag";
import { ChainExplorer, fromScoredChains, parseChainEffectAnalysis } from "nirs4all-ui/chains";
import { DecisionBadge } from "nirs4all-ui/lab";
import { generateNirs4allBrandSvg } from "nirs4all-ui/brand";
import { getNirs4allStyleAsset } from "nirs4all-ui/styles";
import { MetricValueBadge, RuntimeEngineBadge } from "nirs4all-ui/components";
```

`MultimodalDatasetBuilder` is the controlled four-stage Source → Role → Columns →
Validation importer. Pass host-inspected `files` and `draft`, handle
`onAddFiles` / `onRemoveFile` / `onDraftChange`, and return owner inspection
through `validation` after `onValidate`. Reset validation on every draft or file
edit. `onCreate` is enabled only for a current successful validation; hosts also
guard the exact accepted revision. The component performs no file reads, parsing,
identity joins or execution. Its `MultimodalDatasetBuilderProps` and source DTOs
are exported from the same entrypoint. The showroom includes an explicitly
illustrative controlled host; the Web multimodal laboratory uses actual
IO/Formats inspection and materialization. `MultimodalWorkbench.datasetBuilder`
accepts the hosted component while keeping example downloads available.

`MultimodalPipelineEditor` from `nirs4all-ui/multimodal` is a controlled editor for
source branches, per-source preprocessing, PLS/Ridge/MB-PLS/neural models, and a
fixed prediction mean or learned PLS/Ridge meta-model. Import
`nirs4all-ui/assets/multimodal.css` alongside the component:

```tsx
import { useState } from "react";
import { MultimodalPipelineEditor, type MultimodalPipelineDocument } from "nirs4all-ui/multimodal";

const [pipeline, setPipeline] = useState<MultimodalPipelineDocument>(presets[0]!.document);

<MultimodalPipelineEditor
  sources={sources}
  value={pipeline}
  onChange={setPipeline}
  presets={presets}
  onLoadPreset={(id) => setPipeline(structuredClone(presets.find((p) => p.id === id)!.document))}
/>
```

Supply source descriptors and editable preset documents from the host. Loading a
preset replaces the document; subsequent edits remain in that document. The
component shows structural issues and preserves branches and raw inputs across
merge changes. No merge requires one branch; mean or learned merging requires at
least two. Raw merge inputs make a learned merge hybrid. Hosts own file reads,
IO, import validation, native DSL adaptation, fold/group/OOF safeguards, worker
execution, persistence and results. This is a branch-and-optional-merge document,
not an arbitrary native DAG editor. The showroom's full-width example edits real
local state with metadata-only sources and no simulated execution. For actual
training, open the [WASM multimodal laboratory](https://web.nirs4all.org/nirs4all_multimodale/).

### Pipeline chain editor (trial)

`PipelineChainEditor` from `nirs4all-ui/pipelineEditor` edits a nirs4all pipeline
laid out as a signal chain. It is new and not wired into Studio or Web yet. Try it
with the standalone page:

```bash
npm run demo:pipeline-editor   # then open http://localhost:5173/nirs4all-ui/pipeline-editor/
```

The page is served by the showroom dev server only; it is not part of
`npm run site:build`. It loads a mock catalogue and a few pipelines (two of them
Studio presets).

```tsx
import { useState } from "react";
import { PipelineChainEditor, fromCanonicalPipeline, toCanonicalPipeline, type PipelineChainDocument } from "nirs4all-ui/pipelineEditor";
import "nirs4all-ui/assets/pipelineEditor.css";

const [pipeline, setPipeline] = useState<PipelineChainDocument>(() => fromCanonicalPipeline(loaded));

<PipelineChainEditor value={pipeline} onChange={setPipeline} catalog={{ operators }} onUndo={undo} onRedo={redo} />;

run(toCanonicalPipeline(pipeline));
```

- **Document.** The value is the canonical pipeline wrapper (`{ name, description,
  pipeline }`, the list of steps the SDK loads). The editor never converts it to a
  private format: each cell points at a JSON path and edits rewrite only that
  place. Steps it does not model (separation branches, `sample_augmentation`,
  `source_branch`, unknown keys, ...) are shown as raw cells, can be moved,
  bypassed and edited as JSON, and are otherwise left exactly as they were.
- **Catalogue.** `catalog.operators` lists what can be inserted and describes the
  parameters (`PipelineOperatorDefinition`; `nodeRegistry.NodeDefinition` and
  Studio registry entries fit it structurally). No operator is built in. An
  operator absent from the catalogue still renders and its parameters stay
  editable. Inserted steps carry no explicit parameters, so runtime defaults apply
  until a value is set.
- **Layout.** Left-to-right wire between the dataset and results terminals, on a
  24 px grid. A `branch` draws solid fans to full-height lanes; a `source_branch`
  or a `branch` with `by_source: true` and named `steps` draws one lane per data
  source (lanes are the dataset's sources, so none is added from the editor), and
  `merge_sources` reads as a source merge; `_or_`
  alternatives draw a compact bank on dotted wires (one option per variant);
  `_cartesian_` stages sit in a dashed frame; `concat_transform` and
  `feature_augmentation` lists are banks on solid buses. The top-level chain wraps
  onto rows (toggle for a single scrolling row) and zooms.
- **Generators and tuning.** A parameter is fixed, swept (`_or_`, `_range_`,
  `_log_range_`, written under `params`; an existing `_range_` + `param` on a
  model step is edited where it is) or, on models, tuned (`finetune_params.
  model_params`). Cells show the sweep, a `×n` badge and the trial count. The
  variant total is read from generator sizes and marked `≈`; pass `variantCount`
  when the host has the authoritative number.
- **Bypass.** Canonical nirs4all has no enabled flag. A bypassed step, lane or
  group stays in the document as `{ "_bypassed_": <value> }` and
  `toCanonicalPipeline()` leaves it out. Persist the edited document, run the
  canonical one.
- **Keyboard.** One tab stop; arrows travel along the chain and across lanes,
  `Shift+Up/Down` selects the enclosing lane or group, `A` adds after the
  selection, `B` bypasses, `D` duplicates, `Alt+arrows` move the step, `Delete`
  removes, `Enter` opens the step's parameters. `Ctrl+Z` calls the host's
  `onUndo`. Cells also drag onto any insert point.

Hosts own loading, persistence, history, validation and execution. The editor
does not validate pipelines and does not know what an operator computes.

The tuning tests include a copied `ordered_search_space_v1.json` fixture from
full Python `nirs4all/tests/fixtures/tuning`. It verifies that this package
continues to parse and project the Python-generated
`nirs4all.tuning.ordered_search_space` contract; update the Python fixture first
when the contract intentionally changes.

Static assets are published through the existing `nirs4all-ui/assets/*` export:

```css
@import "nirs4all-ui/assets/styles/nirs4all-default.css";
@import "nirs4all-ui/assets/datasetBuilder.css";
@import "nirs4all-ui/assets/workbench.css";
@import "nirs4all-ui/assets/theme.css";
```

```ts
const css = getNirs4allStyleAsset("default-theme");
const builderCss = getNirs4allStyleAsset("dataset-builder");
const labTheme = getNirs4allStyleAsset("quality-lab-theme");
const animatedIcon = generateNirs4allBrandSvg("nirs4all-ui", {
  variant: "icon",
  animated: true,
});
```

## Optional browser entry for vanilla hosts

Pages without their own React tree (Formats and IO demonstrators, for example) can
mount a few existing components through `nirs4all-ui/browser`. It is a separate
build that bundles React 19, React DOM (client) and scheduler, so it never shares
React elements with a host's other React tree. Nothing in the pure view-model or SSR
entries imports it.

| File (`dist/browser/`) | Export | Use |
| --- | --- | --- |
| `nirs4all-ui-browser.iife.js` | `nirs4all-ui/browser/standalone` | Classic `<script>`; defines `globalThis.Nirs4allUIBrowser`. |
| `nirs4all-ui-browser.mjs` | `nirs4all-ui/browser` | ES module with the same browser API; no global assignment. Types: `index.d.ts`. |
| `browser.css` | `nirs4all-ui/browser/styles.css` | Class-scoped styles (no `:root` tokens or global element rules). |

```html
<link rel="stylesheet" href="vendor/ui/browser.css">
<script src="vendor/ui/nirs4all-ui-browser.iife.js"></script>
<script>
  const { mountDatasetPreview, mountSpectraExplorer, mountOwnerProposals } = Nirs4allUIBrowser;
  const card = mountDatasetPreview(document.getElementById("card"), { view: projectedView });
  const spectra = mountSpectraExplorer(document.getElementById("plot"), {
    title: "Raw spectra", axis, axisUnit: "nm", series, onSelect: (id) => hostSelect(id),
  });
  const proposals = mountOwnerProposals(document.getElementById("proposals"), {
    proposals: projected, busy: false,
    onConfirm: (id) => hostConfirm(id),
    onAlternative: (id, choiceId) => hostUseAlternative(id, choiceId),
    onOverride: (id, value) => hostOverride(id, value),
    onUndo: (kind, target) => hostUndo(kind, target),
  });
</script>
```

- Each `mount*` call creates one React root in a dedicated host child and renders
  synchronously. `update(nextProps)` replaces the complete props (no merging);
  `unmount()` releases the root and must run before the host clears or replaces that
  element (for example before `innerHTML = ""`).
- `mountDatasetPreview` accepts only `dataset`, `view` and `className`. Hosts that do not
  hold unique-sample counts pass a projected `view` with truthful labels (such as
  "Records" or "Rows") rather than a `dataset` input.
- `mountSpectraExplorer` takes the `SpectraExplorer` props (plain `values` arrays, `null`
  or `NaN` kept as gaps, unique display ids resolved by the host) and renders the
  explorer's own accessible band-data table (a native `<details>` with a band-index input;
  there is exactly one data table, and non-finite cells read "not available"). The locale
  defaults to English. Remount on axis, signal or series-group changes; use `update` for
  selection or title changes.
- `mountSpectraCompare` takes the `SpectraCompareChart` props: a `before` and an `after`
  layer (`{ id, label, yLabel, axis, series, dashed? }`) overlaid on one shared x-axis.
  Each layer keeps its own x values, which the host passes already in the shared unit
  (the chart converts nothing). When the y labels differ, `after` gets a right y-axis;
  `sharedY` forces one scale and `xDescending` draws wavenumbers high to low. Hover or
  ←/→ reads the nearest point of each layer; a per-layer table is the text alternative.
- `mountOwnerProposals` renders host-projected proposals in the given order, labels
  scores as uncalibrated and shows a dash for missing scores. Alternatives report
  their opaque `choiceId`; overrides report the exact host `choice.value`. The host
  keeps the original owner objects and runs every owner call.

Use `projectN4aInspection` on the verified Core inspection and pass the result
to `mountN4aInspector(element, { inspection, onRequestPreview })`. Keep file
selection in the host. On a preview request, supply the owner response through
`projectN4aPreview` and update the mounted view with the complete props. Mounting
the inspector alone performs no file access or execution.

Hosts stage `nirs4all-ui-browser.iife.js` (or the `.mjs`), `browser.css`,
`THIRD_PARTY_NOTICES.md` and the texts in `LICENSES/THIRD-PARTY/` together, because
the bundle contains MIT-licensed React code.

## Ecosystem package graph

React hosts can import `PackageGraphView` from `nirs4all-ui/packageGraph` and
`nirs4all-ui/assets/packageGraph.css`. Vanilla hosts use `mountPackageGraph`
and the existing browser stylesheet. Supply the
[ecosystem artifact graph](https://github.com/GBeurier/nirs4all-ecosystem/blob/main/docs/contracts/release/artifact-graph.n4a.json)
and, optionally, public release observations. The diagram and accessible table
cover the same artifacts and relationships, including packages without a
public release observation. Use the artifact selector to trace its dependencies
and consumers, and the relationship filter to narrow the trace.

```js
const { mountPackageGraph, projectPackageReleases } = Nirs4allUIBrowser;
const view = mountPackageGraph(document.getElementById("package-graph"), {
  graph,
  releases: projectPackageReleases(graph, releaseTargets, publicSnapshot),
});

function onSnapshotRefresh(graph, releaseTargets, publicSnapshot) {
  view.update({
    graph,
    releases: projectPackageReleases(graph, releaseTargets, publicSnapshot),
  });
}
```

The host provides the current ecosystem
[release target mapping](https://github.com/GBeurier/nirs4all-ecosystem/blob/main/docs/contracts/release/artifact-release-targets.n4a.json)
and Cockpit's public `data/current.json`. Release targets match exactly by
package ID, registry and target name. A channel may have a known status without
a reported version. The same mount keeps its current filters while newer graph
and release snapshot data are rendered. Hosts own refresh scheduling and data
loading.

## Development

```bash
npm install
npm run typecheck
npm test
```

`npm run build` emits ESM JavaScript and declaration files under `dist/`, then
builds the optional browser entry into `dist/browser/` with `vite.browser.config.ts`.

## Immutable release artifact

Release CI builds one tarball and publishes that exact file instead of running
`npm publish` from a second source build. After the normal package gate, create
the tarball and its closed provenance manifest in an empty directory:

```bash
npm run ci
npm run release:artifact -- --output-dir release-artifact
npm run release:artifact:verify -- \
  --manifest release-artifact/nirs4all-ui-release-artifact.v1.json \
  --expected-commit "$(git rev-parse HEAD)"
```

The builder refuses tracked source modifications and records the exact Git
commit, package version, filename, byte size, SHA-256, npm SHA-1 and SHA-512
integrity. Studio and Web must consume the same verified tarball bytes; copying
the source tree or rebuilding separate local `file:` packages is not release
evidence.

## GitHub Pages showcase

The single-page component and helper catalogue lives under `site/`.

```bash
npm run site:dev
npm run site:build
```

`site/src/App.tsx` renders reusable React components separately from the
lab, dataset-builder, runtime, score, brand, style, and asset inventories. `site/public/`
intentionally carries the Pages publication files (`logo.svg`, `favicon.ico`,
`favicon.svg`, `robots.txt`, `sitemap.xml`, and `site.webmanifest`). The site
build also copies the package brand kit to namespaced GitHub Pages URLs under
`assets/brand/nirs4all-ui/` and publishes the reusable visual system under
`assets/brands/`, `assets/styles/`, and `assets/motion/`, while package-level
CSS such as `assets/datasetBuilder.css` and `assets/theme.css` remains
available through the npm asset export.
The npm package keeps the same files available through the
`nirs4all-ui/assets/*` export. The Pages workflow builds with a relative Vite
base so the showcase works at the GitHub project URL and at the root of
`showroom.nirs4all.org`. The custom domain is configured in the repository's
Pages settings, with a DNS CNAME pointing to `gbeurier.github.io`.

The standalone N4a Inspector lives at `/n4a-inspector/`. Its showroom host is
in `site/inspector-host/`. Run `node scripts/build-showroom-inspector.mjs`
after changing the host. The script uses the existing publication source
archive and verifies the deployed WASM digests before updating the standalone
assets and source archive. `npm run site:build` includes those assets in the
Pages artifact.

`site/src/App.test.tsx` is the focused hardening check for the showcase: it
verifies that every public React component, lab, and dataset-builder export
appears in the page and that the mirrored brand/logo, crawler metadata,
manifest, default styles, package CSS assets, motion asset, reusable brand kit,
and canonical URLs stay in sync with the packaged asset set.

### Pipeline preset cards

`PipelinePresetCard` from `nirs4all-ui/components` presents Studio's preset metadata,
complexity, canonical recipe statistics and preview, with host-provided task actions
and icons. Import `nirs4all-ui/assets/pipeline-presets.css` for the shared appearance.
`nirs4all-ui/pipelines` exports the pure canonical preview, statistics and preset
model helpers. The component supports React server rendering for static catalogues;
it owns no routing, API access or application state.

The shared preset content is the snapshot `catalog/studio-presets.json` of nirs4all-recipes, byte for byte:

```bash
python scripts/sync-studio-presets.py --recipes ../nirs4all-recipes
```

`getStudioPipelinePresets()` returns independent copies of all ten defaults and
both task variants, written with the classes of `n4m`. The snapshot keeps the hashes
of the Studio YAML files from which Recipes made it.

### Method comparison table

Import `MethodComparison` from `nirs4all-ui/methodComparison` and the stylesheet
`nirs4all-ui/assets/methodComparison.css`. A vanilla host can call
`mountMethodComparison(element, props)` from the browser entry. Supply method IDs,
documentation URLs and scenarios with their reference, native result, other
libraries and build/binding records. The host owns the selected method, scenario
and metric through `selection` and `onSelect`. Provide numeric values with their
metric and comparison operand. Absent measurements render as a dash. Library
versions, timing statistics, sample counts, tolerances and status come from the
host's evidence artifact. The component performs no scientific comparison.
The card's eye opens a keyboard-accessible comparison of measured times and
deltas for one scenario. Select the title to navigate the full results or the
documentation link to open the method page. Documentation hosts can render
the same evidence to static HTML with `renderDocumentationTable(scenario)`
and serve `assets/methodEvidence.css` beside its `method-languages/` directory.

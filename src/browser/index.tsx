// SPDX-License-Identifier: CeCILL-2.1 OR AGPL-3.0-or-later
/**
 * Optional self-contained browser entry for vanilla (non-React) hosts.
 *
 * Mount functions render existing presentational components into a
 * host element. Each call owns one React root in its own closure: no registry, global
 * bus, store, fetch, owner import, WASM, parser, inference or scientific computation.
 * `update` replaces the complete props; `unmount` releases the root. Hosts keep data
 * loading, storage, execution and the meaning of every id they pass in.
 *
 * Built by `vite.browser.config.ts` into `dist/browser/nirs4all-ui-browser.mjs` (ESM,
 * no global assignment), `nirs4all-ui-browser.iife.js` (global `Nirs4allUIBrowser`)
 * and `browser.css`. Pure view-model/SSR entries never import this module.
 */
import { createElement, type Attributes, type FunctionComponent } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";

import { RunInspector, type RunInspectorProps } from "../inspector/RunInspector.js";
import { ProjectPlayground, type ProjectPlaygroundProps } from "../playground/ProjectPlayground.js";
import { PipelineBuilder, type PipelineBuilderProps } from "../pipelineEditor/PipelineBuilder.js";
import { NodePicker, NodeSettings, type NodePickerProps, type NodeSettingsProps } from "../components/NodeSettings.js";
import { DatasetPreviewCard, type DatasetPreviewCardProps } from "../components/DatasetPreviewCard.js";
import { DatasetSpecBuilder, type DatasetSpecBuilderProps } from "../datasetBuilder/DatasetSpecBuilder.js";
import { OwnerProposalList, type OwnerProposalListProps } from "../datasetBuilder/OwnerProposalList.js";
import { N4aInspector } from "../n4aInspector/N4aInspector.js";
import type { N4aInspectorProps } from "../n4aInspector/types.js";
import { PackageGraphView, type PackageGraphViewProps } from "../packageGraph/PackageGraphView.js";
import { SpectraCompareChart, type SpectraCompareChartProps } from "../qualification/SpectraCompareChart.js";
import { SpectraExplorer, type SpectraExplorerProps } from "../qualification/SpectraExplorer.js";
import {
  ComparisonSummary, MethodComparison, MethodRunChart, PipelineReplay, PipelineRunOverview,
  type ComparisonSummaryProps, type MethodComparisonProps, type MethodRunChartProps, type PipelineReplayProps,
  type PipelineRunOverviewProps,
} from "../methodComparison/index.js";
import "./browser.css";

// Pure `.n4a` projections for vanilla hosts: Core-verified inspection → view, owner preview → view.
export {
  formatN4aBytes,
  linkedN4aArtifacts,
  n4aSectionForKind,
  projectN4aInspection,
  projectN4aPreview,
  N4A_SECTION_LABELS,
  N4A_SECTIONS,
} from "../n4aInspector/model.js";
export type { N4aInspectionDocument, N4aOwnerPreview } from "../n4aInspector/model.js";
export type * from "../n4aInspector/types.js";

export { describeMethodNodes, resolveNode } from "../nodeRegistry/settings.js";
export type { NodeDescription, NodeSetting, NodeValues } from "../nodeRegistry/settings.js";
export type { NodePickerProps, NodeSettingsProps } from "../components/NodeSettings.js";

export type { RunInspectorProps, RunVariant, InspectorTrial, InspectorSearch } from "../inspector/RunInspector.js";
export type { ProjectPlaygroundProps, PlaygroundProject, ProjectPreparation } from "../playground/ProjectPlayground.js";
export type { PipelineBuilderProps, PipelineInputs, PipelineReview, PipelineRoute, PipelineColumnSelector } from "../pipelineEditor/PipelineBuilder.js";
export { itemIdAt } from "../pipelineEditor/model.js";
export type { DatasetPartitionPreview, DatasetSpecBuilderProps, DatasetSpecLoad, DatasetSpecState } from "../datasetBuilder/DatasetSpecBuilder.js";
export type { MethodComparisonProps, MethodRunChartProps } from "../methodComparison/index.js";
export { projectPipelineRuns } from "../methodComparison/index.js";

export type { PackageGraphViewProps } from "../packageGraph/PackageGraphView.js";
export { projectPackageReleases } from "../packageGraph/model.js";
export type { PackageGraph, PackageReleases, PackageReleaseTargets, PublicReleaseSnapshot } from "../packageGraph/model.js";
export type { DatasetPreviewView } from "../dataset/datasetPreview.js";
export type { ExplorerSeries, SpectraExplorerProps } from "../qualification/SpectraExplorer.js";
export type { CompareLayer, SpectraCompareChartProps } from "../qualification/SpectraCompareChart.js";
export type {
  OwnerProposalAlternative,
  OwnerProposalDisplay,
  OwnerProposalListProps,
  OwnerProposalOverrideChoice,
} from "../datasetBuilder/OwnerProposalList.js";

/** Handle returned by every mount function. */
export interface Mounted<P> {
  /** Re-render with complete replacement props (never merged with the previous ones). */
  update(next: P): void;
  /** Release the React root; call before the host clears or replaces the element. */
  unmount(): void;
}

/** Data-only preview props: hosts pass a projected `view` (or a `dataset` input), never React nodes. */
export type BrowserDatasetPreviewProps = Pick<DatasetPreviewCardProps, "dataset" | "view" | "className">;

const ROOT_CLASS = "n4ui-b-root";

function withClass(base: string, extra: string | undefined): string {
  return extra ? `${base} ${extra}` : base;
}

function BrowserDatasetPreview({ dataset, view, className }: BrowserDatasetPreviewProps) {
  // Forward only the three public fields so plain-JS callers cannot inject render hooks.
  const card: DatasetPreviewCardProps = {
    className: withClass("n4ui-b-card", className),
    headerClassName: "n4ui-b-card-header",
    titleClassName: "n4ui-b-card-title",
    descriptionClassName: "n4ui-b-card-description",
    badgeListClassName: "n4ui-b-card-badges",
    badgeClassName: (badge) => `n4ui-b-badge n4ui-b-tone-${badge.tone}`,
    statListClassName: "n4ui-b-card-stats",
    statClassName: (stat) => `n4ui-b-stat n4ui-b-tone-${stat.tone}`,
    statLabelClassName: "n4ui-b-stat-label",
    statValueClassName: "n4ui-b-stat-value",
    statDetailClassName: "n4ui-b-stat-detail",
  };
  if (dataset !== undefined) card.dataset = dataset;
  if (view !== undefined) card.view = view;
  return <DatasetPreviewCard {...card} />;
}

/**
 * The existing spectra explorer, English by default. `SpectraExplorer` owns the only
 * accessible band-data table (non-finite cells read "not available"); the browser entry
 * adds no table, control or prop of its own.
 */
function BrowserSpectraExplorer(props: SpectraExplorerProps) {
  return <SpectraExplorer {...props} locale={props.locale ?? "en"} />;
}

function mountComponent<P extends object>(host: HTMLElement, component: FunctionComponent<P>, props: P): Mounted<P> {
  if (!host || host.nodeType !== 1) {
    throw new TypeError("nirs4all-ui browser: the mount host must be an HTML element");
  }
  const root = createRoot(host);
  let active = true;
  // Synchronous render so vanilla hosts can read the DOM right after mount/update.
  const render = (next: P) => {
    flushSync(() => root.render(<div className={ROOT_CLASS}>{createElement(component, next as Attributes & P)}</div>));
  };
  render(props);
  return {
    update(next: P) {
      if (!active) throw new Error("nirs4all-ui browser: update() called after unmount()");
      render(next);
    },
    unmount() {
      if (!active) return;
      active = false;
      root.unmount();
    },
  };
}

/** Mount a dataset preview card. Formats/IO hosts pass a truthful projected `view`. */
export function mountDatasetPreview(
  host: HTMLElement,
  props: BrowserDatasetPreviewProps,
): Mounted<BrowserDatasetPreviewProps> {
  return mountComponent(host, BrowserDatasetPreview, props);
}

/**
 * Mount the spectra explorer and its own band-data table (English by default). Remount when the
 * axis, signal or series group changes; `update` is for selection and title changes.
 */
export function mountSpectraExplorer(host: HTMLElement, props: SpectraExplorerProps): Mounted<SpectraExplorerProps> {
  return mountComponent(host, BrowserSpectraExplorer, props);
}

function BrowserSpectraCompare(props: SpectraCompareChartProps) {
  return <SpectraCompareChart {...props} locale={props.locale ?? "en"} />;
}

/**
 * Mount the before/after compare chart (English by default): two layers on one shared x-axis,
 * with a second y-axis when their y labels differ. Hosts pass every x value already in the
 * shared unit; the chart converts nothing.
 */
export function mountSpectraCompare(host: HTMLElement, props: SpectraCompareChartProps): Mounted<SpectraCompareChartProps> {
  return mountComponent(host, BrowserSpectraCompare, props);
}

/** Mount the controlled owner proposal list; callbacks stay host-owned. */
export function mountOwnerProposals(host: HTMLElement, props: OwnerProposalListProps): Mounted<OwnerProposalListProps> {
  return mountComponent(host, OwnerProposalList, props);
}

/** Mount the package graph. Update with a new public snapshot without replacing the root. */
export function mountPackageGraph(host: HTMLElement, props: PackageGraphViewProps): Mounted<PackageGraphViewProps> {
  return mountComponent(host, PackageGraphView, props);
}

/** Mount a Methods comparison table. The host provides all evidence and owns selection. */
export function mountMethodComparison(host: HTMLElement, props: MethodComparisonProps): Mounted<MethodComparisonProps> {
  return mountComponent(host, MethodComparison, props);
}

export function mountComparisonSummary(host: HTMLElement, props: ComparisonSummaryProps): Mounted<ComparisonSummaryProps> {
  return mountComponent(host, ComparisonSummary, props);
}

export function mountPipelineReplay(host: HTMLElement, props: PipelineReplayProps): Mounted<PipelineReplayProps> {
  return mountComponent(host, PipelineReplay, props);
}

/** Mount the method run chart. The host filters the runs, owns selection and keeps the run table. */
export function mountMethodRunChart(host: HTMLElement, props: MethodRunChartProps): Mounted<MethodRunChartProps> {
  return mountComponent(host, MethodRunChart, props);
}

export function mountPipelineRunOverview(host: HTMLElement, props: PipelineRunOverviewProps): Mounted<PipelineRunOverviewProps> {
  return mountComponent(host, PipelineRunOverview, props);
}

/**
 * Data-only N4A Inspector props: everything except React nodes. Vanilla hosts keep their file
 * chooser and actions outside the mounted element and pass callbacks for explicit requests.
 */
export type BrowserN4aInspectorProps = Omit<N4aInspectorProps, "sourceSlot" | "headerActions">;

function BrowserN4aInspector(props: BrowserN4aInspectorProps) {
  // Plain-JS callers cannot inject React nodes through the data-only contract.
  const { sourceSlot: _source, headerActions: _actions, ...data } = props as N4aInspectorProps;
  return <N4aInspector {...data} />;
}

/**
 * Mount the read-only `.n4a` inspector. `update` replaces the complete props (inspection, phase,
 * section/selection, previews); previews are requested only through `onRequestPreview` when the
 * user asks, never by mounting or updating.
 */
export function mountN4aInspector(host: HTMLElement, props: BrowserN4aInspectorProps): Mounted<BrowserN4aInspectorProps> {
  return mountComponent(host, BrowserN4aInspector, props);
}

export function mountNodePicker(host: HTMLElement, props: NodePickerProps): Mounted<NodePickerProps> {
  return mountComponent(host, NodePicker, props);
}

export function mountNodeSettings(host: HTMLElement, props: NodeSettingsProps): Mounted<NodeSettingsProps> {
  return mountComponent(host, NodeSettings, props);
}

export function mountDatasetSpecBuilder(host: HTMLElement, props: DatasetSpecBuilderProps): Mounted<DatasetSpecBuilderProps> {
  return mountComponent(host, DatasetSpecBuilder, props);
}

export function mountPipelineBuilder(host: HTMLElement, props: PipelineBuilderProps): Mounted<PipelineBuilderProps> {
  return mountComponent(host, PipelineBuilder, props);
}

export function mountProjectPlayground(host: HTMLElement, props: ProjectPlaygroundProps): Mounted<ProjectPlaygroundProps> {
  return mountComponent(host, ProjectPlayground, props);
}

export function mountRunInspector(host: HTMLElement, props: RunInspectorProps): Mounted<RunInspectorProps> {
  return mountComponent(host, RunInspector, props);
}

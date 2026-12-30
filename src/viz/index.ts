/**
 * nirs4all-ui `viz` domain — the reusable scientific visualization kit.
 *
 * Presentational, dependency-free inline-SVG charts that mirror what nirs4all
 * Studio and the Web/WASM client render: spectra, prediction diagnostics,
 * confusion matrices, distributions, importance/SHAP views (including the
 * spectral importance curve with region bins and optional reference NIR
 * absorption-band annotations), projections,
 * pipeline graphs, and score summaries. Same package boundary as the rest of
 * nirs4all-ui: pure + stateless, NO app state, network/IO, browser globals, or
 * runtime execution. Hosts pass already-computed numeric arrays; each component
 * accepts `className` + color overrides and reads the shared teal palette by
 * default. SVGs include data-derived text descriptions; hosts may override
 * `description` for localized or domain-specific wording. A default stylesheet
 * ships at `nirs4all-ui/assets/viz.css`.
 *
 * Consumed as `nirs4all-ui/viz`.
 */

// --- palette + pure geometry toolkit ---
export * from "./theme.js";
export * from "./geometry.js";

// --- spectra + dataset ---
export * from "./SpectraPlot.js";
export * from "./Histogram.js";
export * from "./BinnedDistribution.js";
export * from "./CorrelationProfile.js";
export * from "./IntervalPlot.js";
export * from "./PcaScatter.js";

// --- regression + classification diagnostics ---
export * from "./PredictionScatter.js";
export * from "./ResidualPlot.js";
export * from "./ConformalIntervalStrip.js";
export * from "./ConfusionMatrix.js";
export * from "./BoxPlot.js";
export * from "./ScoreHeatmap.js";
export * from "./FoldStabilityLines.js";
export * from "./BiasVarianceBars.js";

// --- explainability ---
export * from "./FeatureImportanceBar.js";
export * from "./ShapBeeswarm.js";
export * from "./WaterfallChart.js";
export * from "./SpectralImportanceChart.js";
export * from "./spectralImportance.js";
export * from "./spectralBands.js";
export * from "./ImportanceComparisonChart.js";
export * from "./importanceComparisonModel.js";
export * from "./AgreementMatrix.js";
export * from "./AttributionHeatmap.js";
export * from "./attributionHeatmapModel.js";
export { compactNumber, signedNumber } from "./description.js";

// --- pipeline + scores ---
export * from "./PipelineFlow.js";
export * from "./ScoreSummary.js";
export * from "./Sparkline.js";

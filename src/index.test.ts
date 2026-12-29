import { describe, expect, it } from "vitest";

import * as root from "./index.js";

describe("nirs4all-ui root barrel", () => {
  it("exposes reusable UI, view-model, brand, and style namespaces", () => {
    expect(typeof root.components.DatasetPreviewCard).toBe("function");
    expect(typeof root.conformal.createConformalGuaranteeView).toBe("function");
    expect(typeof root.conformal.createConformalGuaranteeViewForArtifact).toBe("function");
    expect(typeof root.conformal.getTuningCalibrationSource).toBe("function");
    expect(typeof root.dataset.buildDatasetPreview).toBe("function");
    expect(typeof root.keywordRegistry.parseKeywordRegistryDocument).toBe("function");
    expect(typeof root.keywordRegistry.createKeywordRegistryWorkspacePredictionPublicationContract).toBe("function");
    expect(typeof root.nodeRegistry.projectN4mManifest).toBe("function");
    expect(typeof root.robustness.createRobustnessSummaryCards).toBe("function");
    expect(typeof root.runtime.buildRuntimeResultStatusView).toBe("function");
    expect(typeof root.score.formatMetricValue).toBe("function");
    expect(typeof root.tuning.createTuningStudySummary).toBe("function");
    expect(typeof root.tuning.createTuningSearchSpacePreview).toBe("function");
    expect(typeof root.workbench.combineSelection).toBe("function");
    expect(typeof root.playground.Playground).toBe("function");
    expect(typeof root.qualification.buildQualificationReportView).toBe("function");
    expect(typeof root.inspector.Inspector).toBe("function");
    expect(typeof root.n4aInspector.N4aInspector).toBe("function");
    expect(typeof root.n4aInspector.formatN4aBytes).toBe("function");
    expect(typeof root.packageGraph.PackageGraphView).toBe("function");
    expect(typeof root.pipelineEditor.PipelineChainEditor).toBe("function");
    expect(typeof root.pipelineEditor.toCanonicalPipeline).toBe("function");
    expect(root.brand.NIRS4ALL_BRANDS.length).toBeGreaterThanOrEqual(4);
    expect(root.styles.NIRS4ALL_STYLE_ASSETS.map((asset) => asset.id)).toContain("default-theme");
  });
});

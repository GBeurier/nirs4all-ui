import { describe, expect, it } from "vitest";
import { projectPipelineRuns } from "./pipelineRunPoints.js";
import type { ComparisonMeasurement, ComparisonScenario } from "./types.js";

const scenario: ComparisonScenario = {
  id: "wide", label: "Wide synthetic design", hardware: { source: "local", cpu: "Lab CPU" },
  reference: { name: "scikit-learn", language: "Python", status: "measured", milliseconds: 10, timingScope: "fit", statistic: "median" },
  native: {
    name: "n4m", language: "Python", status: "measured", milliseconds: 5, timingScope: "fit", statistic: "median",
    referenceCheck: "pass", referenceDelta: { metric: "Relative RMSE", value: 1e-14 },
  },
  variants: [{
    name: "Core WASM", language: "JavaScript", status: "measured", implementationType: "binding",
    bindingRoute: "js_wasm", milliseconds: 10, timingScope: "fit", statistic: "median",
    nativeCheck: "pass", nativeDelta: { metric: "Relative RMSE vs portable", value: 0 },
  }],
  libraries: [],
};
const runs = [{ id: "wide", label: scenario.label, native: "native.n4a", reference: "ref.n4a",
  variantArchives: [{ path: "wasm.n4a" }] }];

describe("archived pipeline run chart data", () => {
  it("uses the actual comparator and times only comparable local implementations", () => {
    expect(projectPipelineRuns(runs, [scenario])).toMatchObject([
      { archive: "ref.n4a", baseline: true, timeChange: 0 },
      { archive: "native.n4a", difference: 1e-14, comparison: "scikit-learn", timeChange: -50 },
      { archive: "wasm.n4a", metric: "Relative RMSE", difference: 0, comparison: "n4m" },
    ]);
    expect(projectPipelineRuns(runs, [scenario])[2]).not.toHaveProperty("timeChange");
  });

  it("preserves separate graph series for different callable chains with the same library metadata", () => {
    const stock: ComparisonMeasurement = { name: "scikit-learn", language: "Python", version: "1.4.2",
      symbol: "sklearn.cross_decomposition.PLSRegression(k=2) -> sklearn.discriminant_analysis.LinearDiscriminantAnalysis()",
      status: "measured", externalWarning: true, referenceCheck: "informational",
      referenceDelta: { metric: "Maximum absolute difference", value: 0.06 } };
    const hybrid: ComparisonMeasurement = { ...stock, externalWarning: false, referenceCheck: "pass",
      symbol: "pls::simpls.fit(k=2) -> sklearn.discriminant_analysis.LinearDiscriminantAnalysis()",
      referenceDelta: { metric: "Maximum absolute difference", value: 7e-15 } };
    const measured = { ...scenario, libraries: [stock, hybrid] };
    const cases = [{ ...runs[0]!, libraryArchives: [{ path: "stock.n4a", label: "scikit-learn SDK archive" },
      { path: "hybrid.n4a", label: "R pls to scikit-learn SDK archive" }] }];
    const points = projectPipelineRuns(cases, [measured]).filter(point => point.role === "Third-party");
    expect(points).toMatchObject([
      { implementation: "scikit-learn", outcome: "External warning", difference: 0.06 },
      { implementation: "R pls → scikit-learn", outcome: "pass", difference: 7e-15 },
    ]);
    expect(new Set(points.map(point => point.implementationId)).size).toBe(2);
  });

  it("keeps the portable baseline when the archived reference was a standalone control", () => {
    const points = projectPipelineRuns(runs, [{ ...scenario, reference: { ...scenario.reference!, standaloneControl: true } }]);
    expect(points[0]).toMatchObject({ role: "Standalone control" });
    expect(points[0]).not.toHaveProperty("baseline");
    expect(points[1]).toMatchObject({ baseline: true, timeChange: 0 });
  });

  it("retains recorded elapsed times without turning them into a speed comparison", () => {
    const points = projectPipelineRuns(runs, [{ ...scenario, reference: { ...scenario.reference!, timingComparable: false } }]);
    expect(points[1]).toMatchObject({ milliseconds: 5, hardware: "Lab CPU", timingScope: "fit" });
    expect(points[1]).not.toHaveProperty("timeChange");
  });

  it("retains raw archived binding times with their provenance and no relative change", () => {
    const recorded: ComparisonScenario = { ...scenario, hardware: { source: "archive" }, variants: [
      { ...scenario.variants[0]!, timingSource: "archive", timingComparable: false, statistic: "single run" },
    ] };
    const points = projectPipelineRuns(runs, [recorded]);
    const binding = points.find(point => point.archive === "wasm.n4a");
    expect(binding).toMatchObject({ milliseconds: 10, timingScope: "Archived run · fit", timingStatistic: "single run" });
    expect(binding).not.toHaveProperty("timeChange");
  });

  it("uses Methods as the baseline for an original method checked by a scientific control", () => {
    const points = projectPipelineRuns(runs, [scenario], "original");
    expect(points[0]).toMatchObject({ role: "Scientific control" });
    expect(points[0]).not.toHaveProperty("baseline");
    expect(points[1]).toMatchObject({ baseline: true, difference: 1e-14 });
  });

  it("labels the executed C++ baseline as the reference for an original method", () => {
    const reference: ComparisonMeasurement = { name: "n4m", language: "C++", status: "measured", executionRoute: "native_c_abi" };
    const points = projectPipelineRuns(runs, [{ ...scenario, reference,
      canonicalReferenceOperand: "reference" }], "original", { kind: "native", measurement: reference });
    expect(points[0]).toMatchObject({ archive: "ref.n4a", role: "Reference", language: "C++", baseline: true });
    expect(points[1]).toMatchObject({ role: "Binding", difference: 1e-14, comparison: "n4m" });
  });

  it("names the recorded comparator, not the canonical reference, for a check against the C++ run", () => {
    const astropy: ComparisonMeasurement = { name: "astropy.units.spectral", implementationName: "astropy", language: "Python",
      symbol: "astropy.units.spectral", status: "Reference" };
    const cpp: ComparisonMeasurement = { name: "n4m", language: "C++", status: "measured", executionRoute: "native_c_abi",
      symbol: "n4m_estimator_fit", referenceCheck: "pass", referenceDelta: { metric: "Max absolute spectral difference", value: 0 } };
    const control: ComparisonMeasurement = { ...astropy, name: "astropy.units.spectral + spectral_density",
      symbol: "astropy.units.spectral + spectral_density", analyticalControl: true, status: "measured" };
    const points = projectPipelineRuns(runs, [{ ...scenario, reference: control, native: cpp }], undefined,
      { kind: "external", measurement: astropy });
    expect(points.find(point => point.archive === "native.n4a")).toMatchObject({ comparison: "astropy · spectral + spectral_density", outcome: "pass" });
    expect(points.find(point => point.archive === "wasm.n4a")).toMatchObject({ comparison: "n4m C++", outcome: "pass", difference: 0 });
  });

  it("takes the reference verdict and delta of a binding that is not bit-identical to the C++ run", () => {
    const mdatools: ComparisonMeasurement = { name: "mdatools::prep.ref2km", implementationName: "mdatools", language: "R",
      symbol: "mdatools::prep.ref2km", version: "0.15.0", status: "Reference", canonicalImplementation: true };
    const cpp: ComparisonMeasurement = { name: "n4m", language: "C++", status: "measured", executionRoute: "native_c_abi",
      symbol: "n4m_estimator_fit", referenceCheck: "pass", referenceDelta: { metric: "max. absolute error", value: 4.547473508864641e-13 } };
    const dual = (identical: boolean, referenceCheck: "pass" | "fail" | undefined): ComparisonMeasurement => ({
      name: "Methods npm / WASM · output", language: "JavaScript", status: "measured", implementationType: "binding", bindingRoute: "js_wasm",
      nativeCheck: identical ? "pass" : "fail", nativeDelta: { metric: "max. absolute error", value: identical ? 0 : 1.1368683772161603e-13, tolerance: 0 },
      ...(referenceCheck && { referenceCheck, referenceDelta: { metric: "max. absolute error", value: 4.547473508864641e-13 } }),
    });
    const point = (binding: ComparisonMeasurement) => projectPipelineRuns(runs, [{ ...scenario, reference: mdatools, native: cpp,
      canonicalReferenceOperand: "reference", variants: [binding] }], undefined, { kind: "external", measurement: mdatools })
      .find(item => item.archive === "wasm.n4a");
    expect(point(dual(false, "pass"))).toMatchObject({ outcome: "pass", difference: 4.547473508864641e-13, comparison: "mdatools" });
    expect(point(dual(true, "fail"))).toMatchObject({ outcome: "fail", comparison: "mdatools" });
    // Without a recorded reference check the C++ check is used, with its own comparator and delta.
    expect(point(dual(false, undefined))).toMatchObject({ outcome: "fail", difference: 1.1368683772161603e-13, comparison: "n4m C++" });
  });
});

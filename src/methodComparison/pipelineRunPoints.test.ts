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
});

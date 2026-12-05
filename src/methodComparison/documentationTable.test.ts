import { describe, expect, it } from "vitest";
import { renderMethodTable } from "./documentationTable.js";
import { renderComparisonSummary } from "./comparisonSummaryTable.js";
import type { CanonicalReference, ComparisonMeasurement, ComparisonScenario } from "./types.js";

const reference: ComparisonMeasurement = {
  name: "R::pls",
  language: "R",
  version: "2.9",
  status: "measured",
  note: "Held-out predictions; R 4.5",
  milliseconds: 4,
  timingScope: "loaded fit and predict",
  statistic: "median",
};

function scenario(id: string, value: number): ComparisonScenario {
  return {
    id,
    label: `Synthetic ${id}`,
    comparisonProtocol: "Held-out prediction",
    hardware: { source: "local", cpu: "Lab CPU", threadsPerCell: 1 },
    reference,
    native: {
      name: "Portable",
      language: "C++",
      executionRoute: "native_c_abi",
      status: "measured",
      referenceCheck: "pass",
      referenceDelta: { value, metric: "RMSE" },
      milliseconds: 2,
      timingScope: "loaded fit and predict",
      statistic: "median",
    },
    variants: [{
      name: "WASM",
      language: "JavaScript",
      status: "measured",
      nativeCheck: "pass",
      referenceCheck: "fail",
      nativeDelta: { value: 0, metric: "RMSE" },
      referenceDelta: { value: 999, metric: "RMSE" },
      milliseconds: 5,
    }],
    libraries: [{ name: "ikpls", language: "Python", status: "measured" }],
    thirdPartyPairs: [{
      left: "ikpls",
      right: reference.name,
      difference: { value: 0.3, metric: "RMSE" },
    }],
  };
}

describe("renderMethodTable", () => {
  it("shows all cases and pairwise rows in one open table", () => {
    const html = renderMethodTable([scenario("tall", 0), scenario("wide", 2)], "quick");
    expect(html.match(/<table/g)).toHaveLength(1);
    expect(html.match(/data-scenario=/g)).toHaveLength(2);
    expect(html.match(/Third-party pair/g)).toHaveLength(2);
    expect(html).toContain("Held-out predictions; R 4.5");
    expect(html).toContain('title="0 RMSE"');
    expect(html).not.toContain('title="999 RMSE"');
    expect(html).not.toContain("Sample variance");
    expect(html).toContain(">-50.0%<");
    expect(html).toContain("Lab CPU");
    expect(html).not.toContain(">5 ms");
  });

  it("uses the n4m table label and retains the exact tiny difference and identity", () => {
    const work = scenario("case", 8.41234e-15);
    work.native!.name = "Methods · Portable";
    const html = renderMethodTable([work]);
    expect(html).toContain(">n4m · Portable<");
    expect(html).toContain('title="Methods · Portable · C++"');
    expect(html).toContain('title="8.41234e-15 RMSE">8.4e-15<');
  });

  it("does not compute a ratio for different work or display archived times", () => {
    const work = scenario("case", 0);
    const changed = { ...work, reference: { ...reference, timingScope: "includes process launch" } };
    expect(renderMethodTable([changed])).not.toContain("-50.0%");
    expect(renderMethodTable([{ ...changed, hardware: { source: "archive" } }])).not.toContain(" ms");
  });

  it("uses the native comparison for a third party when a reference cannot be replayed", () => {
    const work = scenario("case", 0);
    work.libraries[0]!.nativeDelta = { value: 0.234, metric: "RMSE" };
    work.libraries[0]!.referenceDelta = { value: 5.678, metric: "RMSE" };
    const html = renderMethodTable([work], "quick", "delta", true);
    expect(html).toContain('title="0.234 RMSE"');
    expect(html).not.toContain('title="5.678 RMSE"');
  });
});

describe("renderComparisonSummary", () => {
  it("reports one implementation row with sample variance and matched timing", () => {
    const html = renderComparisonSummary([scenario("tall", 0), scenario("wide", 2)]);
    expect(html.match(/<table/g)).toHaveLength(1);
    expect(html.match(/data-implementation="Portable"/g)).toHaveLength(1);
    expect(html).not.toContain("data-scenario");
    expect(html).toContain("Mean 1 · Sample variance 2");
    expect(html).toContain("Mean 2 ms · Sample variance 0 ms²");
    expect(html).toContain(">-50.0%<");
    expect(html).toContain(">0%<");
    expect(html).not.toContain("999");
  });

  it("keeps distinct metrics, timing hosts and gated failures separate", () => {
    const first = scenario("tall", 0);
    const second = scenario("wide", 400);
    second.hardware = { source: "local", cpu: "Other CPU" };
    second.native!.referenceDelta!.metric = "error fraction";
    second.native!.referenceCheck = "fail";
    const native = renderComparisonSummary([first, second]).split('data-implementation="Portable"')[1]!.split("</tr>")[0];
    expect(native).toContain("n = 1 · 1 other group");
    expect(native).toContain("1 passed · 1 outside tolerance");
    expect(native).not.toContain("Sample variance");
  });

  it("uses one native C++ row across SDK hosts and preserves protocol groups", () => {
    const python = scenario("tall", 0);
    const r = scenario("wide", 0);
    python.native!.executionHost = "Python";
    r.native!.executionHost = "R";
    r.comparisonProtocol = "Selection with holdout";
    r.native!.score = { metric: "Held-out RMSE", value: 0.3 };

    const html = renderComparisonSummary([python, r], false, "n4a");
    expect(html.match(/data-implementation="Portable"/g)).toHaveLength(1);
    const portable = html.split('data-implementation="Portable"')[1]!.split("</tr>")[0];
    expect(portable).toContain("n = 1 · 1 other group");
    expect(portable).toContain("Held-out RMSE");
    expect(portable).toContain("2 passed");
    expect(portable).not.toContain("pipeline host");
  });

  it("uses the measured native C++ row at 0% when another row was timed against it", () => {
    const work = scenario("tall", 0);
    delete work.reference;
    work.libraries = [{ name: "ikpls", language: "Python", status: "measured", milliseconds: 4,
      timingScope: "loaded fit and predict", statistic: "median" }];
    const html = renderComparisonSummary([work]);
    expect(html).toContain("Native C++");
    expect(html).toContain('title="Timing baseline for this comparison">0%</span>');
    expect(html).not.toContain("Run not recorded");
    // A baseline that nothing was timed against has no change to report.
    delete work.libraries[0]!.milliseconds;
    const alone = renderComparisonSummary([work]);
    expect(alone).not.toContain('title="Timing baseline for this comparison"');
    expect(renderMethodTable([work])).not.toContain(">0%<");
    delete work.native;
    const withoutNative = renderComparisonSummary([work]);
    expect(withoutNative).toContain("Run not recorded");
    expect(withoutNative).not.toContain('title="Timing baseline for this comparison">0%</span>');
  });

  it("bases SDK timing on the portable run when a reference was executed outside the SDK", () => {
    const work = scenario("tall", 0);
    work.reference!.standaloneControl = true;
    const html = renderComparisonSummary([work], false, "n4a");
    const portable = html.split('data-implementation="Portable"')[1]!.split("</tr>")[0];
    expect(portable).toContain('title="Timing baseline for this comparison">0%</span>');
    expect(html.match(/Timing baseline for this comparison/g)).toHaveLength(1);
  });

  it("shows CPU build names when the C ABI symbol is shared", () => {
    const work = scenario("tall", 0);
    work.variants = ["BLAS libn4m", "OpenMP libn4m"].map(name => ({
      name, language: "C++", status: "measured", implementationType: "build",
      symbol: "n4m_estimator_transform", nativeCheck: "pass",
    }));
    const html = renderComparisonSummary([work]);
    expect(html).toContain("<b>BLAS</b>");
    expect(html).toContain("<b>OpenMP</b>");
    expect(html).toContain('title="BLAS libn4m · n4m_estimator_transform · C++"');
  });

  it("uses compact reference names and defaults to one row per binding in the summary", () => {
    const work = scenario("case", 0);
    work.reference = { ...reference, name: "R 4.3.3 multiblock 0.8.10, mbpls with standardized predictors." };
    work.variants = [
      { name: "Fit", language: "R", bindingRoute: "r", status: "pass" },
      { name: "State replay", language: "R", bindingRoute: "r", status: "pass" },
      { name: "Rust dynamic", language: "Rust", bindingRoute: "rust_dynamic", status: "pass" },
    ];
    const summary = renderComparisonSummary([work]);
    expect(summary).toContain("<b>multiblock · mbpls</b>");
    expect(summary.match(/>Binding<\/small>/g)).toHaveLength(1);
    expect(summary).not.toContain("Rust dynamic");
    const details = renderMethodTable([work]);
    expect(details).toContain("Rust dynamic");
    expect(details).toContain("State replay");
  });

  it("displays a numerical registry result separately from the native verdict", () => {
    const work = scenario("case", 0);
    delete work.native;
    work.variants = [{
      name: "pls4all", language: "Python", status: "measured", primaryBinding: true,
      bindingRoute: "registry_pls4all", referenceCheck: "pass",
      referenceDelta: { value: 3e-9, metric: "relative RMSE" },
    }];
    const html = renderComparisonSummary([work]);
    expect(html).toContain(">Python registry</small>");
    expect(html).toContain(">3.0e-9</span>");
    expect(html).toContain("Run not recorded");
  });
});

describe("measured comparators when the canonical reference was not run", () => {
  const astropy: ComparisonMeasurement = {
    name: "astropy.units.spectral", implementationName: "astropy", language: "Python",
    symbol: "astropy.units.spectral", version: "8.0.3", status: "Reference",
  };
  const canonical: CanonicalReference = { kind: "external", measurement: astropy };
  const control: ComparisonMeasurement = {
    name: "astropy.units.spectral + spectral_density", language: "Python",
    symbol: "astropy.units.spectral + spectral_density", version: "8.0.3", status: "measured",
    analyticalControl: true, milliseconds: 0.3, statistic: "median",
  };
  const cpp: ComparisonMeasurement = {
    name: "n4m", language: "C++", symbol: "n4m_estimator_fit + n4m_estimator_transform", version: "1.6.0+abi.2.26.0",
    status: "pass", executionRoute: "native_c_abi", referenceCheck: "pass",
    referenceDelta: { value: 2.5e-13, metric: "max. absolute error" },
    milliseconds: 0.05, timingScope: "Native fit and transform", statistic: "median",
  };
  const axis: ComparisonMeasurement = {
    name: "n4m · axis", language: "C++", symbol: cpp.symbol!, version: cpp.version!, status: "pass",
    executionRoute: "native_c_abi", referenceCheck: "pass",
    referenceDelta: { value: 4e-16, metric: "max. absolute error" },
  };
  const binding: ComparisonMeasurement = {
    name: "Methods Python · output", implementationName: "Methods Python", language: "Python", version: "1.6.0+abi.2.26.0",
    status: "pass", implementationType: "binding", bindingRoute: "python", nativeCheck: "pass",
    nativeDelta: { value: 0, metric: "max. absolute error" },
  };
  const direct: ComparisonScenario = {
    id: "density-true", label: "density-True", hardware: { source: "local", cpu: "Lab CPU" },
    reference: control, native: cpp, variants: [axis, binding], libraries: [],
  };
  const cell = (html: string, name: string) => html.split(`data-implementation="${name}"`)[1]!.split("</tr>")[0]!;

  it("shows the control, binding and output checks that were recorded without a canonical operand", () => {
    const html = renderMethodTable([direct], "detail", "delta", false, canonical);
    expect(html).not.toContain("Native variant");
    expect(html).toContain(">Native C++ output<");
    expect(html).not.toContain("Comparison not recorded");
    const run = cell(html, "n4m");
    expect(run).toContain("<b>astropy · spectral + spectral_density</b>");
    expect(run).toContain('title="2.5e-13 max. absolute error"');
    expect(run).toContain('aria-label="Pass"');
    expect(cell(html, "n4m · axis")).toContain('title="4e-16 max. absolute error"');
    const python = cell(html, "Methods Python · output");
    expect(python).toContain("<b>n4m</b><small>C++ · 1.6.0</small>");
    expect(python).toContain('title="0 max. absolute error">0<');
    expect(python).toContain('aria-label="Pass"');
    const independent = cell(html, "astropy.units.spectral + spectral_density");
    expect(independent).toContain(">Scientific control<");
    expect(independent).toContain('aria-label="Control"');
  });

  it("names the actual comparator of a recorded check in the summary and keeps the card for canonical edges", () => {
    const html = renderComparisonSummary([direct], false, "native", canonical);
    expect(cell(html, "n4m")).toContain("max. absolute error · vs astropy · spectral + spectral_density");
    expect(cell(html, "n4m")).not.toContain("· vs astropy<");
    expect(cell(html, "n4m")).toContain("Checked 1 vs astropy · spectral + spectral_density");
    expect(cell(html, "Methods Python")).toContain("max. absolute error · vs n4m C++");
    expect(cell(html, "Methods Python")).toContain(">0</span>");
    expect(html).not.toContain(">0.0<");
    expect(cell(html, "astropy.units.spectral + spectral_density")).toContain(">Control</span>");
    expect(cell(html, "astropy.units.spectral + spectral_density")).not.toContain(">Pending<");
  });

  it("preserves the canonical baseline and its edges when the operand was run", () => {
    const run: ComparisonScenario = { ...direct, id: "density-false", canonicalReferenceOperand: "reference",
      reference: { ...astropy, canonicalImplementation: true, status: "measured", milliseconds: 0.01, statistic: "median" } };
    const detail = renderMethodTable([run], "detail", "delta", false, canonical);
    expect(cell(detail, "astropy.units.spectral")).toContain("role-reference");
    expect(cell(detail, "astropy.units.spectral")).toContain('aria-label="Reference"');
    const summary = renderComparisonSummary([run], false, "native", canonical);
    expect(cell(summary, "n4m")).toContain("max. absolute error · vs astropy<");
    // A binding with only a native check keeps its own comparator.
    expect(cell(summary, "Methods Python")).toContain("· vs n4m C++");
    // Nothing was timed against the reference, so it has no 0% change.
    expect(summary).not.toContain("Timing baseline for this comparison");
  });

  it("does not promote an unrelated third-party reference to a measured comparator", () => {
    const alternative: ComparisonMeasurement = { name: "pls", language: "R", symbol: "pls::plsr", version: "2.8", status: "measured" };
    const html = renderMethodTable([{ ...direct, reference: alternative }], "detail", "delta", false, canonical);
    expect(cell(html, "n4m")).toContain("Comparison not recorded");
    expect(cell(html, "n4m")).not.toContain("2.5e-13");
    // The binding is still compared with the C++ run it was measured against.
    expect(cell(html, "Methods Python · output")).toContain('aria-label="Pass"');
  });

  it("keeps the product name of a binding and the callable symbol in its tooltip", () => {
    const octave: ComparisonMeasurement = {
      name: "Octave MEX via DAG-ML", language: "Octave", version: "1.6.0+abi.2.26.0", status: "measured",
      symbol: "preprocessing.resampling.axis_unit_conversion → models.regularized.ridge",
      implementationType: "binding", bindingRoute: "octave", nativeCheck: "pass",
      nativeDelta: { value: 0, metric: "Max absolute spectral difference" },
    };
    const html = renderComparisonSummary([{ ...direct, variants: [octave] }], false, "n4a", canonical);
    expect(html).toContain("<b>Octave MEX via DAG-ML</b>");
    expect(html).toContain("→ models.regularized.ridge · Octave");
    expect(html).not.toContain("<b>preprocessing");
  });

  it("shows a binding's diagnostic check against the independent witness it was recorded with", () => {
    const witness: ComparisonMeasurement = { name: "SciPy distances with independent maximin folds", language: "Python",
      version: "NumPy 1.26.4, scipy 1.11.4", status: "Executed witness" };
    const mismatches: ComparisonMeasurement = {
      name: "Methods Python · test index mismatches", implementationName: "Methods Python", language: "Python",
      status: "pass", implementationType: "binding", bindingRoute: "python", primaryBinding: true,
      diagnosticCheck: "informational", diagnosticDelta: { value: 0, metric: "test index mismatches", tolerance: 0, acceptance: "maximum" },
    };
    const work: ComparisonScenario = { id: "fold-1", label: "Fold 1", diagnosticReferenceName: witness.name,
      variants: [mismatches], libraries: [witness] };
    const original: CanonicalReference = { kind: "native", measurement: { name: "n4m", language: "C++", status: "Reference" } };
    const html = renderMethodTable([work], "detail", "delta", true, original);
    const python = cell(html, mismatches.name);
    expect(python).toContain("<b>SciPy distances with independent maximin folds</b>");
    expect(python).toContain('title="0 test index mismatches · threshold ≤ 0"');
    expect(python).toContain('aria-label="Limited"');
    expect(cell(html, witness.name)).toContain('aria-label="Exploratory"');
    const summary = renderComparisonSummary([work], true, "native", original);
    expect(cell(summary, "Methods Python")).toContain("test index mismatches · vs SciPy");
    expect(cell(summary, "Methods Python")).toContain("1 limited comparison");
    expect(cell(summary, witness.name)).toContain(">Exploratory</span>");
  });
});

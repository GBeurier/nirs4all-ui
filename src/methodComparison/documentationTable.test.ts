import { describe, expect, it } from "vitest";
import { comparisonRows, renderMethodTable } from "./documentationTable.js";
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
  it("keeps the CPU-build difference against portable n4m when C++ diverges from its external reference", () => {
    const work = scenario("tall", 0.093);
    const cpp = { ...work.native!, referenceCheck: "fail" as const };
    const build: ComparisonMeasurement = { name: "BLAS", language: "C++", status: "measured",
      implementationType: "build", nativeCheck: "pass", nativeDelta: { value: 0, metric: "max abs" },
      referenceCheck: "fail", referenceDelta: { value: 0.093, metric: "max abs" },
      reviewedReferenceLimit: "The external solve stops at a different iteration." };
    const canonical = { kind: "external" as const, measurement: reference };
    const cli: ComparisonScenario = { ...work, native: cpp, variants: [build], canonicalReferenceOperand: "reference" };
    const sdk: ComparisonScenario = { ...cli, variants: [build, cpp],
      native: { name: "Portable SDK", language: "Python", status: "measured" }, portableMatchesCpp: true };
    for (const [run, inSdk] of [[cli, false], [sdk, true]] as const) {
      const rows = comparisonRows(run, false, inSdk, canonical);
      expect(rows.find(row => row.row === build)).toMatchObject({ comparator: cpp, outcome: "pass", difference: build.nativeDelta });
      expect(rows.find(row => row.row === cpp)).toMatchObject({ comparator: reference, outcome: "fail" });
    }
    build.nativeCheck = "fail";
    build.referenceCheck = "pass";
    expect(comparisonRows(sdk, false, true, canonical).find(row => row.row === build)?.outcome).toBe("fail");
  });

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

  it("shows elapsed time relative to native C++ on the canonical reference row", () => {
    const slow = { ...scenario("tall", 0), canonicalReferenceOperand: "reference" as const };
    const fast = { ...scenario("wide", 0), canonicalReferenceOperand: "reference" as const };
    fast.reference = { ...reference, milliseconds: 3 };
    fast.native!.milliseconds = 6;
    const canonical: CanonicalReference = { kind: "external", measurement: reference };

    const table = renderComparisonSummary([slow, fast], false, "native", canonical);
    const referenceRow = table.split('class="role-reference"')[1]!.split("</tr>")[0];
    const nativeRow = table.split('class="role-native"')[1]!.split("</tr>")[0];
    expect(referenceRow).toContain("Mean 1.25×");
    expect(referenceRow).toContain("vs n4m C++");
    expect(nativeRow).not.toContain("vs n4m C++");
    expect(renderComparisonSummary([fast], false, "native", canonical)).toContain("Mean 0.5×");
  });

  it("leaves out the reference multiplier without comparable local C++ times", () => {
    const work = scenario("case", 0);
    const native = work.native!;
    const missingNative = { ...work };
    delete missingNative.native;
    const cases: ComparisonScenario[] = [
      missingNative,
      { ...work, native: { ...native, milliseconds: 0 } },
      { ...work, native: { ...native, statistic: "single" } },
      { ...work, reference: { ...reference, timingScope: "includes process launch" } },
      { ...work, reference: { ...reference, timingComparable: false } },
      { ...work, hardware: { source: "archive" } },
      { ...work, native: { ...native, implementationType: "binding" } },
    ];
    for (const candidate of cases) {
      expect(renderComparisonSummary([candidate])).not.toContain("Reference elapsed time divided by C++ elapsed time");
    }
  });

  it("keeps distinct metrics, timing hosts and gated failures separate", () => {
    const first = scenario("tall", 0);
    const second = scenario("wide", 400);
    second.hardware = { source: "local", cpu: "Other CPU" };
    second.native!.referenceDelta!.metric = "error fraction";
    second.native!.referenceCheck = "fail";
    const native = renderComparisonSummary([first, second]).split('data-implementation="Portable"')[1]!.split("</tr>")[0];
    expect(native).toContain("1 more measurement");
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
    expect(portable).toContain("1 more measurement");
    expect(portable).toContain("Held-out RMSE");
    expect(portable).toContain("2 passed");
    expect(portable).not.toContain("pipeline host");
  });

  it("groups third-party calls by callable and keeps protocol measurements separate", () => {
    const first = scenario("tall", 0);
    const second = scenario("wide", 0);
    first.comparisonProtocol = "Original SDK execution";
    second.comparisonProtocol = "Matched SDK execution";
    const library: ComparisonMeasurement = {
      name: "multiblock", language: "R", version: "0.8.10", symbol: "multiblock::mbpls",
      status: "measured", referenceCheck: "pass", referenceDelta: { metric: "RMSE", value: 0.05 },
    };
    first.libraries = [library];
    second.libraries = [{ ...library, symbol: "multiblock::mbpls (SIMPLS)" },
      { ...library, symbol: "multiblock::multiblock_pls" }];

    const html = renderComparisonSummary([first, second], false, "n4a");
    const rows = html.split('data-implementation="multiblock"').slice(1);
    expect(rows).toHaveLength(2);
    expect(rows[0]!.split("</tr>")[0]).toContain("1 more measurement");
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
    expect(cell(html, "astropy.units.spectral + spectral_density")).toContain(">Scientific control</span>");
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

  it("keeps operations within the same binding route in separate measurement series", () => {
    const cpp: ComparisonMeasurement = { name: "n4m", language: "C++", status: "measured", executionRoute: "native_c_abi" };
    const fit: ComparisonMeasurement = { name: "R fit", language: "R", status: "measured", bindingRoute: "r",
      version: "1.6.0", implementationType: "binding", nativeCheck: "pass",
      nativeDelta: { value: 0, metric: "Max absolute difference", tolerance: 1e-10 } };
    const restored = { ...fit, name: "R fitted-state replay", nativeDelta: { ...fit.nativeDelta!, value: 2e-15 } };
    const run: ComparisonScenario = { id: "shared", label: "Shared fixture", native: cpp, canonicalReferenceOperand: "native",
      variants: [fit, restored], libraries: [] };
    const html = renderComparisonSummary([run], false, "native", { kind: "native", measurement: cpp });
    expect(html).toContain("1 more measurement");
    expect(html).toContain("Max absolute difference · vs n4m · R fit");
    expect(html).toContain("Max absolute difference · vs n4m · R fitted-state replay");
    expect(html).not.toContain("n = 2");
  });

  it("keeps two verified library profiles separate and shows their recorded comparator", () => {
    const portable: ComparisonMeasurement = { name: "n4m", language: "C++", status: "measured", executionRoute: "native_c_abi" };
    const external: ComparisonMeasurement = { name: "mdatools", language: "R", symbol: "mdatools::pls", version: "0.15.0",
      status: "measured", comparisonProfile: "Stock", externalWarning: true, referenceCheck: "informational",
      note: "The stock score eigenvalue differs from centered calibration-score variance.",
      referenceDelta: { value: 6.15, metric: "Maximum absolute field difference" } };
    const adapted: ComparisonMeasurement = { ...external, comparisonProfile: "Adapted", externalWarning: false,
      note: "Measured with centered calibration-score variance.", referenceCheck: "pass",
      referenceDelta: { value: 6.2e-15, metric: "Maximum absolute field difference" } };
    const run: ComparisonScenario = { id: "rank-one", label: "Rank one", recordedComparator: true,
      native: portable, reference: { ...portable }, canonicalReferenceOperand: "native",
      variants: [], libraries: [external, adapted] };
    const html = renderComparisonSummary([run], false, "native", { kind: "native", measurement: portable });
    expect(html.match(/data-implementation="mdatools"/g)).toHaveLength(2);
    expect(html).toContain("6.2e-15");
    expect(html).toContain("External warning");
    expect(html).toContain("Maximum absolute field difference · vs n4m C++");
    expect(html).toContain("centered calibration-score variance");
    expect(html).not.toContain(">Pending<");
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
    expect(cell(summary, witness.name)).toContain(">Scenario comparator</span>");
  });
});

/** Values recorded by the matched-direct spectral cohort (candidate e1168a37): kubelka_munk, mdatools::prep.ref2km. */
describe("a binding measured against the canonical reference and, separately, the C++ run", () => {
  const metric = "max. absolute error";
  const mdatools: ComparisonMeasurement = {
    name: "mdatools::prep.ref2km", implementationName: "mdatools", language: "R", symbol: "mdatools::prep.ref2km",
    version: "0.15.0", status: "measured", canonicalImplementation: true,
  };
  const canonical: CanonicalReference = { kind: "external", measurement: { ...mdatools, status: "Reference" } };
  const cpp: ComparisonMeasurement = {
    name: "n4m", language: "C++", status: "pass", version: "1.6.0+abi.2.26.0", symbol: "n4m_estimator_fit + n4m_estimator_transform",
    executionRoute: "native_c_abi", referenceCheck: "pass", referenceDelta: { value: 4.547473508864641e-13, metric },
    note: "Elementwise allclose · rtol 1e-10 · atol 1e-11",
  };
  const wasm = (identical: boolean, overrides: Partial<ComparisonMeasurement> = {}): ComparisonMeasurement => ({
    name: "Methods npm / WASM · output", implementationName: "Methods npm / WASM", language: "JavaScript", version: "1.6.0",
    implementationType: "binding", bindingRoute: "js_wasm", status: "measured",
    nativeCheck: identical ? "pass" : "fail",
    nativeDelta: { value: identical ? 0 : 1.1368683772161603e-13, metric, tolerance: 0 },
    referenceCheck: "pass", referenceDelta: { value: 4.547473508864641e-13, metric },
    note: identical ? "npm package over WASM · Output bit-identical to the C++ output"
      : "npm package over WASM · Output 196 of 384 entries differ from the C++ output, by up to 4 ulp",
    ...overrides,
  });
  /** The Python route records the same dual facts without a stated tolerance. */
  const python = (overrides: Partial<ComparisonMeasurement> = {}): ComparisonMeasurement => ({
    name: "Methods Python · output", implementationName: "Methods Python", language: "Python", version: "1.6.0+abi.2.26.0",
    implementationType: "binding", bindingRoute: "python", status: "pass", nativeCheck: "pass",
    nativeDelta: { value: 0, metric }, referenceCheck: "pass", referenceDelta: { value: 4.547473508864641e-13, metric },
    note: "Elementwise allclose · rtol 0 · atol 0 · Against the reference: elementwise allclose · rtol 1e-10 · atol 1e-11",
    ...overrides,
  });
  const live = (id: string, variants: ComparisonMeasurement[], extra: Partial<ComparisonScenario> = {}): ComparisonScenario => ({
    id: `live-spectral/preprocessing.signal_conversion.kubelka_munk/${id}`, label: id,
    comparisonProtocol: "live_spectral_v1/preprocessing.signal_conversion.kubelka_munk",
    reference: mdatools, native: cpp, canonicalReferenceOperand: "reference", variants, libraries: [], ...extra,
  });
  /** Bit-identical first, so that the owner note of the first scenario would read "bit-identical" for the whole group. */
  const cases = [
    live("gaussian/percent", [python(), wasm(true)]),
    live("gaussian/fraction", [python(), wasm(false)]),
    live("laplace/fraction", [python(), wasm(false)]),
  ];
  const cell = (html: string, name: string) => html.split(`data-implementation="${name}"`)[1]!.split("</tr>")[0]!;

  it("states the verdict and delta against the reference and keeps the C++ bit identity in its own disclosure", () => {
    const html = renderComparisonSummary(cases, false, "native", canonical);
    const row = cell(html, "Methods npm / WASM");
    // Two of the three cases are not bit-identical to C++, and all three pass the reference.
    expect(row).toContain('<span class="n4-summary-state is-passed"');
    expect(row).toContain(">Passed</span><small>3 passed</small>");
    for (const text of ["Failed", "outside tolerance", "Partially validated"]) expect(row).not.toContain(text);
    expect(row).toContain("4.5e-13");
    expect(row).toContain("max. absolute error · vs mdatools");
    expect(row).toContain("Checked 3 vs mdatools");
    // The native delta is not promoted into the Difference column.
    expect(row).not.toContain("1.1e-13");
    const disclosure = row.split('<details class="n4-ledger-result n4-summary-native">')[1]!.split("</details>")[0]!;
    // The visible label names its comparator, so it cannot be read as a result against mdatools.
    expect(disclosure).toContain(">Not bit-identical to n4m C++ · 2 of 3</span>");
    expect(disclosure).toContain("measured separately from the verdict against the reference (tolerance 0)");
    expect(disclosure).toContain("1 bit-identical · 2 not bit-identical");
    expect(disclosure).toContain("largest difference 1.1368683772161603e-13 max. absolute error");
    expect(disclosure).toContain('<span aria-hidden="true">≠</span>');
    // The owner note of the first case would claim bit identity for the whole group.
    expect(row).not.toContain("Output bit-identical");
  });

  it("does not assert bit identity when the owner stated no zero tolerance", () => {
    const row = cell(renderComparisonSummary(cases, false, "native", canonical), "Methods Python");
    expect(row).toContain(">Passed</span><small>3 passed</small>");
    expect(row).toContain(">Within tolerance of n4m C++ · 3 of 3</span>");
    expect(row).not.toMatch(/bit-identical/i);
    expect(row).not.toContain("(tolerance 0)");
    // Every case carries the same note, so it still describes the group.
    expect(row).toContain("Elementwise allclose · rtol 0 · atol 0");
  });

  it("shows the reference verdict, its exact delta and the separate C++ check in the case details", () => {
    const html = renderMethodTable(cases, "detail", "delta", false, canonical);
    const body = (id: string) => html.split(`data-scenario="live-spectral/preprocessing.signal_conversion.kubelka_munk/${id}"`)[1]!.split("</tbody>")[0]!;
    const differs = cell(body("gaussian/fraction"), "Methods npm / WASM · output");
    expect(differs).toContain('aria-label="Pass"');
    expect(differs).toContain('title="4.547473508864641e-13 max. absolute error"');
    expect(differs).toContain("mdatools");
    expect(differs).toContain("Not bit-identical to n4m C++, measured separately from the reference verdict · 1.1368683772161603e-13 max. absolute error at tolerance 0");
    expect(cell(body("gaussian/percent"), "Methods npm / WASM · output")).toContain("Bit-identical to n4m C++, measured separately");
    const exact = cell(body("gaussian/fraction"), "Methods Python · output");
    expect(exact).toContain("Within tolerance of n4m C++, measured separately from the reference verdict · 0 max. absolute error<");
    expect(exact).not.toContain("at tolerance");
  });

  it("keeps a reference failure that the C++ run shares, with its reviewed limit when the owner recorded one", () => {
    const uniform = (limit?: string) => live("uniform/beads", [wasm(true, {
      referenceCheck: "fail", referenceDelta: { value: 0.001314889202831182, metric },
      ...(limit && { reviewedReferenceLimit: limit }),
    })], { native: { ...cpp, referenceCheck: "fail" } });
    const limit = "The authored Octave solver amplifies rounding on uniform spectra.";
    const reviewed = cell(renderComparisonSummary([cases[0]!, uniform(limit)], false, "native", canonical), "Methods npm / WASM");
    expect(reviewed).toContain(">Partially validated</span><small>1 passed · 1 outside tolerance</small>");
    expect(reviewed).toContain(limit);
    // Bit identity with C++ does not turn the reference failure into a pass.
    expect(reviewed).toContain(">Bit-identical to n4m C++ · 2 of 2</span>");
    expect(reviewed).not.toContain(">Passed<");
    const unreviewed = cell(renderComparisonSummary([cases[0]!, uniform()], false, "native", canonical), "Methods npm / WASM");
    expect(unreviewed).toContain(">Failed</span><small>1 passed · 1 outside tolerance</small>");
    // The Difference column averages the two cases, the failing one included: (4.5e-13 + 1.3149e-3) / 2.
    expect(unreviewed).toContain("6.6e-4");
  });

  it("falls back to the proven C++ check, with its own comparator and delta, when no reference check was recorded", () => {
    const { referenceCheck: _check, referenceDelta: _delta, ...onlyNative } = wasm(false);
    const missing = live("uniform/percent", [onlyNative]);
    const row = cell(renderComparisonSummary([missing], false, "native", canonical), "Methods npm / WASM");
    expect(row).toContain(">Failed</span><small>1 outside tolerance</small>");
    expect(row).toContain("1.1e-13");
    expect(row).toContain("max. absolute error · vs n4m C++");
    expect(row).toContain("Checked 1 vs n4m C++");
    // No reference value is invented, and the check already used as the verdict is not repeated as a separate fact.
    expect(row).not.toContain("mdatools");
    expect(row).not.toContain("4.5e-13");
    expect(row).not.toContain("n4-summary-native");
  });

  it("does not take a reference verdict when the canonical operand is the C++ run itself", () => {
    const original: CanonicalReference = { kind: "native", measurement: { name: "n4m", language: "C++", status: "Reference" } };
    const { reference: _reference, ...scenario } = live("gaussian/fraction", [wasm(false)], { canonicalReferenceOperand: "native" });
    const row = cell(renderComparisonSummary([scenario], true, "native", original), "Methods npm / WASM");
    expect(row).toContain(">Failed</span><small>1 outside tolerance</small>");
    expect(row).toContain("1.1e-13");
    expect(row).not.toContain("4.5e-13");
    expect(row).not.toContain("n4-summary-native");
  });

  it("reads an external warning from the check that carries it", () => {
    const beads: ComparisonMeasurement = { ...mdatools, name: "BEADS toolbox.beads", implementationName: "BEADS toolbox", symbol: "BEADS toolbox.beads" };
    const pybaselines = (check: "pass" | "informational", warning = false): ComparisonMeasurement => ({
      name: "pybaselines", implementationName: "pybaselines", language: "Python", version: "1.2.1", status: "measured",
      referenceCheck: check, referenceDelta: { value: check === "pass" ? 4.471881922540888e-07 : 0.001631533025886256, metric },
      ...(warning && { externalWarning: true }),
    });
    const scenario = (check: "pass" | "informational", warning = false) => live(`case/${check}${warning}`, [],
      { reference: beads, libraries: [pybaselines(check, warning)] });
    const warned = cell(renderComparisonSummary([scenario("pass"), scenario("pass"), scenario("informational", true)], false, "native",
      { kind: "external", measurement: beads }), "pybaselines");
    // Only the last case carries the warning. It is neither dropped nor relabelled as a limit of the comparison.
    expect(warned).toContain("<small>2 passed · 1 external warning</small>");
    expect(warned).not.toContain("limited comparison");
    const mixed = cell(renderComparisonSummary([scenario("informational", true), scenario("informational")], false, "native",
      { kind: "external", measurement: beads }), "pybaselines");
    expect(mixed).toContain("<small>1 external warning · 1 limited comparison</small>");
    expect(mixed).toContain(">Limited</span>");
    expect(cell(renderComparisonSummary([scenario("informational", true)], false, "native", { kind: "external", measurement: beads }), "pybaselines"))
      .toContain(">External warning</span>");
  });
});

import { describe, expect, it } from "vitest";
import { renderMethodTable } from "./documentationTable.js";
import { renderComparisonSummary } from "./comparisonSummaryTable.js";
import type { ComparisonMeasurement, ComparisonScenario } from "./types.js";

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

  it("uses the measured native C++ row at 0% when there is no reference", () => {
    const work = scenario("tall", 0);
    delete work.reference;
    const html = renderComparisonSummary([work]);
    expect(html).toContain("Native C++");
    expect(html).toContain('title="Timing baseline for this comparison">0%</span>');
    expect(html).not.toContain("Run not recorded");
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

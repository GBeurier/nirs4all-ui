import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { nativeReferenceScore } from "./canonicalReference.js";
import { ComparisonSummary } from "./ComparisonSummary.js";
import { MethodComparison } from "./MethodComparison.js";
import type { ComparisonMethod, ComparisonScenario } from "./types.js";

const methods: ComparisonMethod[] = [
  {
    name: "PLS",
    id: "models.pls",
    family: "Regression",
    documentation: "methods/pls.html",
    scenarios: [
      {
        id: "wide",
        label: "12 × 60",
        hardware: { source: "local", cpu: "Lab CPU" },
        seed: 123,
        algorithmSeed: 42,
        seedPolicy: "fixed",
        stochastic: true,
        reference: {
          name: "sklearn",
          language: "Python",
          version: "1.5",
          status: "Reference",
        },
        native: {
          name: "Scalar",
          language: "C++",
          status: "Qualified",
          referenceCheck: "pass",
          referenceDelta: { value: 0, metric: "RMSE" },
          milliseconds: 0,
        },
        libraries: [{ name: "pls", language: "R", status: "Informational" }],
        variants: [{ name: "WASM", language: "JS", status: "Not run" }],
      },
    ],
  },
];
describe("MethodComparison", () => {
  it("shows both measured modes together on the method page", () => {
    const method = { ...methods[0]!, pipelineScenarios: [{
      ...methods[0]!.scenarios[0]!,
      native: { name: "SDK run", language: "Python", status: "Qualified" },
    }] };
    const html = renderToStaticMarkup(<ComparisonSummary method={method} />);
    expect(html).toContain('aria-label="CLI comparisons"');
    expect(html).toContain('aria-label="n4a comparisons"');
    expect(html).not.toContain('type="radio"');
    expect(html.match(/<table/g)).toHaveLength(2);
    const sdk = renderToStaticMarkup(<ComparisonSummary method={method} executionMode="n4a" />);
    expect(sdk).toContain("SDK run");
    expect(sdk).not.toContain('data-implementation="Scalar"');
  });

  it("keeps direct runs out of an SDK view with no pipeline evidence", () => {
    const sdk = renderToStaticMarkup(<ComparisonSummary method={methods[0]!} executionMode="n4a" />);
    expect(sdk).not.toContain('data-implementation="Scalar"');
    expect(sdk).toContain("No comparison results were recorded");
  });

  it("labels a standalone scientific control distinctly from a pipeline reference", () => {
    const example = methods[0]!;
    const scenario = example.scenarios[0]!;
    const method = { ...example, pipelineScenarios: [{
      ...scenario, reference: { ...scenario.reference!, standaloneControl: true },
    }] };
    const sdk = renderToStaticMarkup(<ComparisonSummary method={method} executionMode="n4a" />);
    expect(sdk).toContain("Standalone control");
    expect(sdk).toContain("Outside SDK");
  });

  it("includes a measured dynamic Rust pipeline binding in the SDK table", () => {
    const example = methods[0]!;
    const scenario = example.scenarios[0]!;
    const method: ComparisonMethod = { ...example, pipelineScenarios: [{
      ...scenario, variants: [{ name: "Core Rust", language: "Rust", status: "measured",
        bindingRoute: "rust_dynamic", nativeCheck: "pass", nativeDelta: { value: 0, metric: "RMSE" } }],
    }] };
    const sdk = renderToStaticMarkup(<ComparisonSummary method={method} executionMode="n4a" />);
    expect(sdk).toContain('data-implementation="Core Rust"');
    expect(sdk).toContain("Passed");
  });

  it("opens a linked pipeline scenario as the table scope", () => {
    const example = methods[0]!;
    const scenario = example.scenarios[0]!;
    const method = { ...example, pipelineScenarios: [scenario,
      { ...scenario, id: "linked", native: { ...scenario.native!, name: "Linked SDK run" } },
    ] };
    const sdk = renderToStaticMarkup(<ComparisonSummary method={method} executionMode="n4a" initialScenario="linked" />);
    expect(sdk).toContain('data-implementation="Linked SDK run"');
    expect(sdk).not.toContain('data-implementation="Scalar"');
  });

  it("displays all comparison groups, including exact zeros and absent measurements", () => {
    const html = renderToStaticMarkup(
      <MethodComparison
        methods={methods}
        selection={{ method: "models.pls", scenario: "wide", metric: "delta" }}
        onSelect={() => {}}
      />,
    );
    for (const text of [
      'title="0 RMSE"',
      "0 ms",
      "—",
      "12 × 60",
      'data-implementation="Scalar"',
      'data-implementation="pls"',
      ">Binding</span>",
      ">Reference</span>",
      "Dataset seed 123",
      "Algorithm seed 42 (fixed)",
      'aria-label="Pass"',
      "sklearn",
      "WASM",
      "Not run",
      "1.5",
      "methods/pls.html",
    ])
      expect(html).toContain(text);
  });
  it("renders the entire catalog in category sections on one page", () => {
    const list = Array.from({ length: 60 }, (_, i) => ({
      ...methods[0]!,
      id: `m-${i}`,
    }));
    const html = renderToStaticMarkup(
      <MethodComparison methods={list} selection={{ method: "", scenario: "", metric: "delta" }} onSelect={() => {}} />,
    );
    expect(html.match(/data-algo=/g)).toHaveLength(60);
    expect(html).not.toContain("Catalog pages");
    expect(html).toContain('aria-label="Parity icon legend"');
    for (const label of ["Agrees within tolerance", "Diverges", "Limited comparison", "Check pending", "Original method", "Reference missing"])
      expect(html).toContain(label);
    expect(html).toContain('class="n4mc-mode-prompt" aria-hidden="true"><svg');
    expect(html).not.toContain('class="n4mc-mode-logo"');
    expect(html.match(/class="n4mc-mode-panel" data-mode="CLI"/g)).toHaveLength(60);
    expect(html).not.toContain('role="tablist"');
    expect(html).not.toContain("n4mc-card-warn");
  });
  it("supports catalog entries with no measured scenario", () => {
    const html = renderToStaticMarkup(
      <MethodComparison
        methods={[
          { id: "original", name: "Original", family: "Models", scenarios: [] },
        ]}
        selection={{ method: "original", scenario: "", metric: "score" }}
        onSelect={() => {}}
      />,
    );
    expect(html).toContain("No scenario was measured");
  });
  it("keeps the canonical callable, C++ delta, and comparable local time in the card", () => {
    const method = methods[0]!;
    const scenario = method.scenarios[0]!;
    const timing = { timingScope: "fit and transform", statistic: "median" };
    const reference = { ...scenario.reference!, ...timing, symbol: "sklearn.cross_decomposition.PLSRegression", milliseconds: 0.028 };
    const html = renderToStaticMarkup(<MethodComparison methods={[{
      ...method, canonicalReference: { kind: "external", measurement: reference },
      scenarios: [{ ...scenario, canonicalReferenceOperand: "reference", reference,
        native: { ...scenario.native!, ...timing, executionRoute: "native_c_abi", milliseconds: 0.042 },
      }, { id: "pending", label: "Binding run required", executed: false, libraries: [], variants: [] }],
    }]} selection={{ method: "", scenario: "", metric: "delta" }} onSelect={() => {}} />);
    expect(html).toContain("<b>PLSRegression</b>");
    expect(html).toContain("C++ vs reference · RMSE: 0");
    expect(html).toContain("C++ speed relative to reference </span>0.667×");
    expect(html).toContain("Lab CPU");
    expect(html).toContain('class="n4mc-mode-panel" data-mode="CLI"');
    expect(html).not.toContain('class="n4mc-mode-panel" data-mode="n4a"');
  });
  it("takes the C++ score from the selected execution mode and the same reference", () => {
    const method = methods[0]!;
    const scenario = method.scenarios[0]!;
    const reference = scenario.reference!;
    const binding = { ...scenario.native!, language: "Python", primaryBinding: true,
      referenceDelta: { metric: "RMSE", value: 9 } } as const;
    const direct = { ...scenario.native!, executionRoute: "native_c_abi" as const,
      referenceDelta: { metric: "RMSE", value: 0.1 } };
    const pipelineCpp = { ...direct, referenceDelta: { metric: "RMSE", value: 0.2 } };
    const cli = { ...scenario, canonicalReferenceOperand: "reference" as const, native: direct };
    const pipeline = { ...cli, native: binding, variants: [pipelineCpp] };
    const paired = { ...method, canonicalReference: { kind: "external" as const, measurement: reference },
      scenarios: [cli], pipelineScenarios: [pipeline] };
    expect(nativeReferenceScore(paired, false)?.mean).toBe(0.1);
    expect(nativeReferenceScore(paired, true)?.mean).toBe(0.2);
    expect(nativeReferenceScore({ ...paired, pipelineScenarios: [{ ...pipeline, variants: [] }] }, true)?.mean)
      .toBeUndefined();
    const differentReference = { ...scenario, native: binding, variants: [pipelineCpp] };
    expect(nativeReferenceScore({ ...paired, pipelineScenarios: [differentReference] }, true)?.mean).toBeUndefined();
  });

  it("does not promote a recorded alternative to reference in full run details", () => {
    const method = methods[0]!;
    const scenario = method.scenarios[0]!;
    const alternative = { ...scenario.reference!, name: "pls", symbol: "pls::plsr", language: "R" };
    const html = renderToStaticMarkup(<MethodComparison methods={[{
      ...method, canonicalReference: { kind: "external", measurement: scenario.reference! },
      scenarios: [{ ...scenario, reference: alternative }],
    }]} selection={{ method: method.id, scenario: "", metric: "delta" }} onSelect={() => {}} />);
    expect(html).toContain("Third-party");
    expect(html).toContain("Comparison not recorded");
    expect(html.slice(html.indexOf("Full CLI run details"))).not.toContain('class="role-reference"');
  });

  it("only warns when a test explicitly varies the algorithm seed", () => {
    const method = methods[0]!;
    const scenario = method.scenarios[0]!;
    const render = (scenario: ComparisonScenario) => renderToStaticMarkup(
      <MethodComparison methods={[{ ...method, scenarios: [scenario] }]}
        selection={{ method: "", scenario: "", metric: "delta" }} onSelect={() => {}} />,
    );
    const priorReceipt = { ...scenario, seedPolicy: "unrecorded" } as unknown as ComparisonScenario;
    const priorHtml = render(priorReceipt);
    expect(priorHtml).not.toContain("seed unrecorded");
    expect(priorHtml).not.toContain("n4mc-card-warn");
    expect(render({ ...scenario, seedPolicy: "varies" })).toContain("Random seed varies between runs");
  });
  it("keeps external protocol warnings out of the pass and fail counts", () => {
    const method = methods[0]!;
    const scenario = method.scenarios[0]!;
    const html = renderToStaticMarkup(<MethodComparison methods={[{ ...method, scenarios: [{
      ...scenario,
      libraries: [{ name: "softImpute", language: "R", status: "measured", referenceCheck: "informational",
        externalWarning: true, referenceDelta: { value: 0.1, metric: "Relative RMSE" } }],
    }] }]} selection={{ method: "", scenario: "", metric: "delta" }} onSelect={() => {}} />);
    expect(html).toContain("<b>1</b> external warning");
    expect(html).toContain("<b>1</b> passed");
    expect(html).toContain("<b>0</b> failed");
  });
  it("withholds a delta when its alternate comparator cannot be identified", () => {
    const example = methods[0]!;
    const scenario = example.scenarios[0]!;
    const reference = { ...scenario.reference!, symbol: "sklearn.cross_decomposition.PLSRegression" };
    const alternative = { name: "pls", language: "R", symbol: "pls::plsr", version: "2.8", status: "measured" };
    const method: ComparisonMethod = {
      ...example, canonicalReference: { kind: "external", measurement: reference },
      pipelineScenarios: [{
        ...scenario, reference: alternative,
        native: { name: "Methods SDK", language: "Python", status: "pass", referenceCheck: "pass",
          referenceDelta: { value: 3.17, metric: "RMSE" } },
      }],
    };
    const html = renderToStaticMarkup(<ComparisonSummary method={method} executionMode="n4a" />);
    expect(html.match(/role-reference/g)).toHaveLength(1);
    expect(html).toContain('data-implementation="sklearn"');
    expect(html).not.toContain('data-implementation="pls"');
    expect(html).toContain("Not used in this scope");
    expect(html).not.toContain("3.17");
    expect(html).toContain('data-implementation="Methods SDK"');
  });

  it("keeps C++ as its own reference without showing a binding delta and places AOM last", () => {
    const method = methods[0]!;
    const scenario = method.scenarios[0]!;
    const native = { name: "n4m", language: "C++", status: "measured", symbol: "aom_pop.example" };
    const html = renderToStaticMarkup(
      <MethodComparison methods={[
        { id: "aom_pop.example", name: "AOM Example", family: "aom_pop",
          canonicalReference: { kind: "native", measurement: native },
          scenarios: [{ ...scenario, native: { ...native, executionRoute: "native_c_abi" },
            variants: [{ name: "Methods Python", language: "Python", status: "measured",
              primaryBinding: true, referenceDelta: { value: 8e-15, metric: "relative RMSE" } }],
          }],
        },
        method,
      ]} selection={{ method: "", scenario: "", metric: "delta" }} onSelect={() => {}} />,
    );
    const aom = html.slice(html.lastIndexOf('data-algo="aom_pop.example"'));
    expect(aom).toContain("n4m C++ is the reference");
    expect(aom).not.toContain("n4mc-reference-delta");
    expect(aom).not.toContain("8e-15");
    expect(html.indexOf('data-category="Regression"')).toBeLessThan(html.indexOf('data-category="aom_pop"'));
  });
});

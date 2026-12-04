import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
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
  it("offers both measured modes with a single results table on the method page", () => {
    const method = { ...methods[0]!, pipelineScenarios: [{
      ...methods[0]!.scenarios[0]!,
      native: { name: "SDK run", language: "Python", status: "Qualified" },
    }] };
    const html = renderToStaticMarkup(<ComparisonSummary method={method} />);
    expect(html.match(/type="radio"/g)).toHaveLength(2);
    expect(html.match(/<table/g)).toHaveLength(1);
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
      "0.0 ms",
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
    expect(html).toContain('class="n4mc-mode-logo" aria-hidden="true"');
    expect(html.match(/data-mode="Native"[^>]+aria-selected="true"/g)).toHaveLength(60);
    expect(html.match(/data-mode="nirs4all"[^>]+aria-selected="false"/g)).toHaveLength(60);
    expect(html.match(/class="n4mc-mode-panel" role="tabpanel"/g)).toHaveLength(60);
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
  it("keeps recorded reference descriptions and raw local times visible in the catalog", () => {
    const method = methods[0]!;
    const scenario = method.scenarios[0]!;
    const html = renderToStaticMarkup(<MethodComparison methods={[{ ...method, scenarios: [
      { ...scenario,
        reference: { ...scenario.reference!, name: "NumPy", symbol: "NumPy PCG64 and addition" },
        native: { ...scenario.native!, executionRoute: "native_c_abi", milliseconds: 0.042, timingScope: "fit and transform" },
      },
      { id: "pending", label: "Binding run required", executed: false, libraries: [], variants: [] },
    ] }]} selection={{ method: "", scenario: "", metric: "delta" }} onSelect={() => {}} />);
    expect(html).toContain("PCG64 and addition");
    expect(html).not.toContain("Call unspecified");
    expect(html).toContain("0.042 ms · Lab CPU · fit and transform");
    expect(html).toContain("1 executed scenario");
    expect(html).toContain('class="n4mc-mode-label" aria-hidden="true">n4a');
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
  it("keeps a descriptive reference behind the card's help control", () => {
    const method = methods[0]!;
    const scenario = method.scenarios[0]!;
    const note = "R 4.3.3 multiblock 0.8.10, mbpls with standardized predictors.";
    const reference = { name: note, language: "R", status: "measured" };
    const html = renderToStaticMarkup(
      <MethodComparison methods={[{ ...method, scenarios: [{ ...scenario, reference }] }]}
        selection={{ method: "", scenario: "", metric: "delta" }} onSelect={() => {}} />,
    );
    expect(html).toContain('><span>multiblock</span></span><b>mbpls</b></span>');
    expect(html).toContain('data-lang="r" role="img" aria-label="R"');
    expect(html).toContain(`<strong>R · ${note}</strong>`);
    // The difference is measured inside the reference frame, labelled for assistive technology only.
    const frame = html.slice(html.indexOf('class="n4mc-reference-frame"'), html.indexOf('class="n4mc-card-results"'));
    expect(frame).toContain('<span class="n4mc-sr">Difference </span>0</span>');
    expect(frame).toContain('class="n4mc-reference-help"');
  });

  it("shows a binding difference, keeps the score in the details, and places AOM last", () => {
    const method = methods[0]!;
    const scenario = { ...method.scenarios[0]! };
    delete scenario.native;
    const binding = {
      name: "Methods Python",
      language: "Python",
      status: "measured",
      primaryBinding: true,
      referenceDelta: { value: 8e-15, metric: "relative RMSE" },
      score: { value: 1.47, metric: "heldout_rmse" },
    };
    const html = renderToStaticMarkup(
      <MethodComparison methods={[
        { id: "aom_pop.example", name: "AOM Example", family: "aom_pop", scenarios: [] },
        { ...method, scenarios: [{ ...scenario, variants: [binding] }] },
      ]} selection={{ method: "", scenario: "", metric: "delta" }} onSelect={() => {}} />,
    );
    expect(html).toContain("relative RMSE: 8e-15 · vs sklearn · via Python");
    expect(html).toContain(">8e-15</span>");
    expect(html).toContain("<p>heldout_rmse: 1.47 · Methods Python · ");
    expect(html).not.toContain("n4mc-reference-observation");
    expect(html.indexOf('data-category="Regression"')).toBeLessThan(html.indexOf('data-category="aom_pop"'));
    expect(html.indexOf('data-algo="models.pls"')).toBeLessThan(html.indexOf('data-algo="aom_pop.example"'));
  });
});

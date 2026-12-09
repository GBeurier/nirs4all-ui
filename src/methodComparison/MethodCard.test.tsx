import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { nativeReferenceScore } from "./canonicalReference.js";
import { methodEvidence } from "./evidence.js";
import { MethodComparison } from "./MethodComparison.js";
import type { ComparisonMeasurement, ComparisonMethod, ComparisonScenario, SdkRecipe } from "./types.js";
import { methodCategory } from "./validationDisplay.js";

const mdatools: ComparisonMeasurement = {
  name: "mdatools::prep.ref2km", implementationName: "mdatools", language: "R", symbol: "mdatools::prep.ref2km",
  version: "0.15.0", status: "measured",
};
const metric = "max. absolute error";
const cpp = (checks: Partial<ComparisonMeasurement> = {}): ComparisonMeasurement => ({
  name: "n4m", language: "C++", status: "pass", executionRoute: "native_c_abi", ...checks,
});
const wasm = (checks: Partial<ComparisonMeasurement>): ComparisonMeasurement => ({
  name: "Methods npm / WASM", language: "JavaScript", status: "measured", implementationType: "binding", bindingRoute: "js_wasm", ...checks,
});

/** One kubelka_munk case: the reference and the C++ run were both measured and compared. */
const measured: Partial<ComparisonScenario> = {
  reference: mdatools, canonicalReferenceOperand: "reference", comparisonProtocol: "live_spectral_v1/kubelka_munk",
  native: cpp({ referenceCheck: "pass", referenceDelta: { value: 4.5e-13, metric } }),
  variants: [wasm({ nativeCheck: "fail", referenceCheck: "pass", referenceDelta: { value: 4.5e-13, metric } })],
};
/** The owner declared the comparison with the reference, but recorded no reference run. */
const unrecorded: Partial<ComparisonScenario> = { canonicalReferenceOperand: "reference", native: cpp() };
/** generic-binding-conformance-v1 of the receipts: bindings against the portable build, no reference, no C++ run. */
const sharedFixture: Partial<ComparisonScenario> = {
  id: "generic-binding-conformance-v1", label: "Binding conformance · shared fixture",
  native: { name: "n4m", language: "Python", status: "baseline", primaryBinding: true, bindingRoute: "python" },
  variants: [wasm({
    nativeCheck: "pass", bindingConformance: { basis: "portable n4m via Python", outcome: "pass" },
    nativeDelta: { value: 1.6480569013779018e-16, metric: "max. scaled error", tolerance: 1e-9, acceptance: "maximum" },
  })],
};

const method = (scenarios: Partial<ComparisonScenario>[]): ComparisonMethod => ({
  id: "preprocessing.signal_conversion.kubelka_munk", name: "Kubelka-Munk", family: "Preprocessing",
  canonicalReference: { kind: "external", measurement: mdatools },
  scenarios: scenarios.map((scenario, index) => ({ id: `case-${index}`, label: `case ${index}`, libraries: [], variants: [], ...scenario })),
});
const card = (scenarios: Partial<ComparisonScenario>[]) => renderToStaticMarkup(
  <MethodComparison methods={[method(scenarios)]} selection={{ method: "", scenario: "", metric: "delta" }} onSelect={() => {}} />,
);
/** The mark of the "n4m C++ vs reference" line and its text alternative. */
const cppMark = (html: string) => /n4mc-cpp-result[\s\S]*?n4mc-parity-ref is-(\w+)/.exec(html)?.[1];
const cppText = (html: string) => /n4mc-sr">(n4m C\+\+ vs reference[^<]*)</.exec(html)?.[1];
const bindings = (html: string) => /n4mc-sr">(Bindings: [^<]*)</.exec(html)?.[1];
const cardSpeed = (html: string) => /C\+\+ speed relative to reference <\/span>([^<]+)/.exec(html)?.[1];

describe("the C++ reference mark of a method card", () => {
  const five = Array<Partial<ComparisonScenario>>(5).fill(measured);

  it("stays pending when a declared reference comparison has no reference measurement", () => {
    const html = card([...five, unrecorded]);
    expect(cppMark(html)).toBe("pending");
    expect(cppText(html)).toBe("n4m C++ vs reference · 5 passed · 0 failed · 0 informational · 1 not recorded. ");
    expect(html).toContain("n4mc-reference-delta is-pending");
    expect(cppMark(card(five))).toBe("pass");
    expect(cppText(card(five))).not.toContain("not recorded");
  });

  it("is not made pending by a run that declared no comparison with the reference", () => {
    expect(cppMark(card([...five, { id: "later", label: "Binding run required", executed: false }]))).toBe("pass");
  });

  it("lets a recorded failure win over the missing measurement", () => {
    const failed = { ...measured, native: cpp({ referenceCheck: "fail", referenceDelta: { value: 1, metric } }) };
    expect(cppMark(card([measured, failed, unrecorded]))).toBe("fail");
  });

  it("is counted by the C++ score without becoming a result", () => {
    const { checks, count } = nativeReferenceScore(method([measured, unrecorded]), false)!;
    expect(checks).toEqual({ pass: 1, fail: 0, informational: 0, missing: 1 });
    expect(count).toBe(1);
  });

  it("keeps the recorded reference and score for a payload without the canonical field", () => {
    const { canonicalReference: _canonical, ...legacy } = method([measured]);
    const scenarios = legacy.scenarios.map(({ canonicalReferenceOperand: _operand, ...scenario }) => scenario);
    const payload = { ...legacy, scenarios, pipelineScenarios: scenarios };
    const html = renderToStaticMarkup(<MethodComparison methods={[payload]}
      selection={{ method: "", scenario: "", metric: "delta" }} onSelect={() => {}} />);
    expect(html).toContain("mdatools::prep.ref2km");
    expect(cppMark(html)).toBe("pass");
    expect(html.match(/aria-label="Scientific reference"/g)).toHaveLength(1);
    expect(html).toContain('data-mode="CLI"');
    expect(html).toContain('data-mode="n4a"');
    expect(html).not.toContain('role="tablist"');
    expect(nativeReferenceScore(payload, true)?.mean).toBe(4.5e-13);
    const other = { ...scenarios[0]!, reference: { ...mdatools, version: "0.16.0" } };
    expect(nativeReferenceScore({ ...payload, pipelineScenarios: [other] }, false)).toBeUndefined();
  });
});

describe("the reference timing badge", () => {
  const hardware = { source: "local", cpu: "Lab CPU", threadsPerCell: 1 } as const;
  const timed = (referenceMs: number, nativeMs: number): Partial<ComparisonScenario> => ({
    ...measured,
    comparisonProtocol: "Matched timing",
    hardware,
    reference: { ...mdatools, milliseconds: referenceMs, timingScope: "fit and predict", statistic: "median" },
    native: cpp({ milliseconds: nativeMs, timingScope: "fit and predict", statistic: "median" }),
  });

  it("uses the matching timing runs even when a larger group supplies the numerical delta", () => {
    const untimed = Array<Partial<ComparisonScenario>>(4).fill(measured);
    const differentCpu = { ...timed(1000, 1), hardware: { ...hardware, cpu: "Other CPU" } };
    const scenarios = [...untimed, timed(4, 2), timed(8, 2), differentCpu];
    const score = nativeReferenceScore(method(scenarios), false)!;
    expect(score.count).toBe(4);
    expect(score.timing?.count).toBe(2);
    expect(cardSpeed(card(scenarios))).toBe("3×");
  });

  it("stacks the speed under the numerical delta in the same mode", () => {
    const measurement = timed(1, 2);
    const withDelta = { ...measurement, native: { ...measured.native!, ...measurement.native! } };
    const html = card([withDelta]);
    expect(html).toMatch(/data-mode="CLI"[\s\S]*n4mc-reference-values[\s\S]*n4mc-reference-delta[\s\S]*Δ[\s\S]*n4mc-reference-time/);
    expect(cardSpeed(html)).toBe("0.5×");
    expect(html.indexOf('data-mode="CLI"')).toBeLessThan(html.indexOf('class="n4mc-reference-time"'));
    expect(cardSpeed(card([{ ...withDelta, reference: { ...measurement.reference!, timingComparable: false } }]))).toBe("—");
    expect(cardSpeed(card([measured]))).toBe("—");
  });

  it("keeps the same timing visible when a catalog link opens the method detail", () => {
    const payload = method([timed(6, 2)]);
    const html = renderToStaticMarkup(<MethodComparison methods={[payload]}
      selection={{ method: payload.id, scenario: "", metric: "delta" }} onSelect={() => {}} />);
    expect(html).toMatch(/n4mc-reading-head[\s\S]*n4mc-reference-time[\s\S]*Reference time <b>3× C\+\+ time/);
  });

  it("shows a single archived n4a ratio only for a comparable C++ and reference pair", () => {
    const archive = {
      timingSource: "archive", timingComparable: true, timingScope: "fit and predict", statistic: "single run",
    } as const;
    const run = {
      ...method([measured]).scenarios[0]!, id: "archive-a",
      native: cpp({ ...archive, milliseconds: 2 }),
      reference: { ...mdatools, ...archive, milliseconds: 8 },
    } satisfies ComparisonScenario;
    const second = { ...run, id: "archive-b", reference: { ...run.reference, milliseconds: 20 } };
    const payload = { ...method([measured]), pipelineScenarios: [run, second] };
    const html = renderToStaticMarkup(<MethodComparison methods={[payload]}
      selection={{ method: "", scenario: "", metric: "delta" }} onSelect={() => {}} />);
    expect(nativeReferenceScore(payload, true)?.timing).toMatchObject({ archived: true, count: 1, multiplier: 4 });
    expect(html).toMatch(/data-mode="n4a"[\s\S]*n4mc-reference-time[\s\S]*≈4×/);

    const incompatible = { ...run, reference: { ...run.reference, timingScope: "fit only" } };
    const unmatched = { ...run, reference: { ...run.reference, timingComparable: false } };
    expect(nativeReferenceScore({ ...payload, pipelineScenarios: [incompatible, unmatched] },
      true)?.timing).toBeUndefined();
  });

  it("uses legacy paired direct receipts but leaves arbitrary unlabeled timings unmatched", () => {
    const direct = {
      ...measured, hardware, comparisonProtocol: "Direct C++ and reference on matched pipeline inputs",
      reference: { ...mdatools, canonicalImplementation: true, milliseconds: 6 },
      native: cpp({ milliseconds: 2 }),
    };
    expect(cardSpeed(card([direct]))).toBe("3×");
    expect(cardSpeed(card([{ ...direct, comparisonProtocol: "Unrelated protocol" }]))).toBeUndefined();
    expect(cardSpeed(card([{ ...direct, reference: { ...direct.reference, referenceOtherVersion: true } }]))).toBeUndefined();
    expect(cardSpeed(card([direct, direct, timed(1, 2)]))).toBe("0.5×");
  });

  it("uses the comparable median from a live spectral receipt", () => {
    const direct = {
      ...timed(9, 3), comparisonProtocol: "live_spectral_v1/preprocessing.scatter.snv",
      reference: { ...mdatools, language: "Python", canonicalImplementation: true, milliseconds: 9, statistic: "median", samples: 3 },
      native: cpp({ milliseconds: 3, timingScope: "Direct fit and transform", statistic: "median", samples: 3 }),
    };
    expect(cardSpeed(card([direct]))).toBe("3×");
    expect(cardSpeed(card([{ ...direct, reference: { ...direct.reference, statistic: "single" } }]))).toBeUndefined();
  });
});

describe("the binding marks of a method card with a shared binding-only conformance run", () => {
  it("do not count the run as a canonical comparison that was not made", () => {
    const html = card([measured, measured, sharedFixture]);
    expect(bindings(html)).toContain("JavaScript vs reference: passed (2 passed)");
    expect(bindings(html)).not.toContain("not compared");
    expect(cppMark(html)).toBe("pass");
  });

  it("still show a canonical case that was not compared", () => {
    // The same rows with a declared protocol are a canonical case whose comparison is missing.
    const html = card([measured, measured, { ...sharedFixture, comparisonProtocol: "live_spectral_v1/kubelka_munk" }]);
    expect(bindings(html)).toContain("JavaScript vs reference: not checked (2 passed, 1 not compared with the reference)");
  });

  it("is not a missing reference in the catalog filter either", () => {
    expect(methodEvidence(method([measured, sharedFixture])).missingReference).toBe(0);
    expect(methodEvidence(method([measured, { ...sharedFixture, comparisonProtocol: "live_spectral_v1/kubelka_munk" }])).missingReference).toBe(1);
    expect(methodEvidence(method([measured, { id: "x", label: "x" }])).missingReference).toBe(1);
  });
});

describe("the compact card of an SDK recipe", () => {
  const recipe: SdkRecipe = {
    label: "SDK recipe",
    summary: "MomentStack is a composition, not one native operation.",
    steps: ["Fit every declared base model fold by fold.", "Combine the held-out predictions with a Ridge meta-model."],
    documentation: [
      { label: "Method page", href: "methods/models_ensembles_moment_stack.html" },
      { label: "Fixed Ridge and PLS recipe", href: "parity/portable_stack_recipes.html#fixed-ridge-and-pls-recipe" },
    ],
    scopes: [
      { id: "fixed-moment-stack-oof-v1", role: "fold_local_oof_base_predictions", summary: "Fold-local columns.", control: "independent_reference" },
      { id: "default-single-response-sdk-v1", role: "default_stack_single_response", summary: "Default stack.", control: "standalone_owner_conformance" },
    ],
    profileNote: "These host routes are declared by the named profiles. They credit no check.",
    constituentChecks: { count: 20, credit: "none", note: "The owner fits run in C++ equal the SDK entries. This is not a C++ run of MomentStack." },
  };
  const recipeMethod = (change: Partial<ComparisonMethod> = {}): ComparisonMethod => ({
    id: "models.ensembles.moment_stack", name: "moment stack", family: "Models", documentation: "methods/models_ensembles_moment_stack.html",
    validation: { category: "original", status: "pending", reason: "Binding conformance is incomplete.", variants: [] },
    sdkRecipe: recipe,
    scenarios: [{ id: "direct", label: "direct", libraries: [], variants: [] }],
    pipelineScenarios: [{ id: "fixed-moment-stack-oof-v1", label: "fixed", libraries: [], variants: [],
      native: { name: "n4m (Python SDK)", language: "Python", status: "measured", referenceCheck: "pass" },
      reference: { name: "NumPy", language: "Python", status: "measured" } }],
    pipelineReplay: "pipeline-replay.html?method=models.ensembles.moment_stack",
    ...change,
  });
  /** The method's own card: the catalog legend around it is shared page text. */
  const html = (current: ComparisonMethod) => /<article[\s\S]*<\/article>/.exec(renderToStaticMarkup(
    <MethodComparison methods={[current]} selection={{ method: "", scenario: "", metric: "delta" }} onSelect={() => {}} />))![0];

  it("names the SDK recipe where a reference would be, and not a pending reference", () => {
    const shown = html(recipeMethod());
    expect(shown).toContain('data-reference-kind="sdk-recipe"');
    expect(shown).toMatch(/n4mc-reference-identity[^>]*><b>SDK recipe<\/b><span class="n4mc-reference-language">checked per scope</);
    expect(shown).not.toContain("Reference pending");
    expect(shown).toContain('data-algo="models.ensembles.moment_stack"');
  });

  it("invents no C++ comparison, reference delta or reference verdict", () => {
    const shown = html(recipeMethod());
    expect(shown).not.toContain("n4mc-cpp-result");
    expect(shown).not.toContain("n4mc-reference-delta");
    expect(shown).not.toContain("n4m C++ is the reference");
    expect(shown).not.toContain("n4m C++ vs reference");
    expect(shown).not.toContain("Native C++");
  });

  it("keeps the original category and the documentation link", () => {
    const shown = html(recipeMethod());
    expect(methodCategory(recipeMethod())).toBe("original");
    expect(shown).toContain('href="methods/models_ensembles_moment_stack.html"');
    expect(shown).toContain("Original or theory-based method");
  });

  it("states the composition, each scope's own control and the constituent checks without crediting them", () => {
    const shown = html(recipeMethod());
    expect(shown).toContain("Fit every declared base model fold by fold.");
    expect(shown).toContain("<code>fixed-moment-stack-oof-v1</code> · independent reference");
    expect(shown).toContain("<code>default-single-response-sdk-v1</code> · standalone Methods estimator (conformance control)");
    expect(shown).toContain("This is not a C++ run of MomentStack.");
    expect(shown).toContain("They credit no check.");
  });

  it("links the method page, the recipe page and the scoped evidence of the n4a view", () => {
    const shown = html(recipeMethod());
    expect(shown).toContain('<a href="parity/portable_stack_recipes.html#fixed-ridge-and-pls-recipe">Fixed Ridge and PLS recipe</a>');
    expect(shown).toContain('<a href="methods/models_ensembles_moment_stack.html">Method page</a>');
    // The card still opens the pipeline replay of the recorded scopes from its n4a view.
    expect(methodEvidence(recipeMethod()).scenarioCount).toBe(1);
  });

  it("is ignored for a method that has a canonical reference", () => {
    const native = recipeMethod({ canonicalReference: { kind: "native", measurement: { name: "n4m", language: "C++", status: "Reference", symbol: "models.ensembles.moment_stack" } } });
    const shown = html(native);
    expect(shown).toContain('data-reference-kind="native"');
    expect(shown).toContain("Native C++");
    expect(shown).not.toContain("SDK recipe");
  });

  it("leaves every other method card unchanged", () => {
    const shown = card([measured]);
    expect(shown).not.toContain("sdk-recipe");
    expect(shown).not.toContain("checked per scope");
    expect(shown).toContain('data-reference-kind="external"');
    const { sdkRecipe: _recipe, ...withoutRecipe } = recipeMethod();
    const plain = html(withoutRecipe);
    expect(plain).toContain("Reference pending");
    expect(plain).not.toContain("SDK recipe");
  });
});

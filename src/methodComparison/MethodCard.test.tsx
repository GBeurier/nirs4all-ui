import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { nativeReferenceScore } from "./canonicalReference.js";
import { methodEvidence } from "./evidence.js";
import { MethodComparison } from "./MethodComparison.js";
import type { ComparisonMeasurement, ComparisonMethod, ComparisonScenario } from "./types.js";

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

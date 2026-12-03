import { describe, expect, it } from "vitest";
import { renderMethodTable } from "./documentationTable.js";
import type { ComparisonMeasurement, ComparisonScenario } from "./types.js";

const reference: ComparisonMeasurement = {
  name: "R::pls",
  language: "R",
  version: "2.9",
  status: "measured",
  note: "Held-out predictions; R 4.5",
  milliseconds: 4,
  timingScope: "loaded fit and predict",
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
      status: "measured",
      referenceCheck: "pass",
      referenceDelta: { value, metric: "RMSE" },
      milliseconds: 2,
      timingScope: "loaded fit and predict",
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
    expect(html).toContain("1 ± 1.4142");
    expect(html).toContain("2 ± 0");
    expect(html).toContain("2× as fast");
    expect(html).toContain("Lab CPU");
    expect(html).not.toContain(">5 ms");
  });

  it("does not compute a ratio for different work or display archived times", () => {
    const work = scenario("case", 0);
    const changed = { ...work, reference: { ...reference, timingScope: "includes process launch" } };
    expect(renderMethodTable([changed])).not.toContain("× as fast");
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

import { describe, expect, it } from "vitest";
import { renderDocumentationTable } from "./documentationTable.js";
import type { ComparisonScenario } from "./types.js";

describe("scientific comparison table", () => {
  const scenario: ComparisonScenario = {
    id: "narrow",
    label: "Narrow & tall",
    libraries: [],
    variants: [],
    reference: {
      name: "pkg::reference",
      language: "R",
      version: "2.0",
      status: "measured",
      milliseconds: 2,
    },
    native: {
      name: "libn4m",
      language: "C++",
      status: "measured",
      milliseconds: 1,
      referenceCheck: "fail",
      referenceDelta: {
        value: 1e-5,
        metric: "absolute error",
        tolerance: 1e-8,
      },
      note: "<untrusted>",
    },
  };
  it("keeps a short name and a full identity, labels and scales timings, and escapes evidence", () => {
    const html = renderDocumentationTable(scenario, "quick");
    expect(html).toContain(">reference</b>");
    expect(html).toContain('title="pkg::reference"');
    expect(html).toContain("width:50.000%");
    expect(html).toContain('aria-label="Fail"');
    expect(html).toContain("&lt;untrusted&gt;");
    expect(html).not.toContain("<untrusted>");
  });
  it("does not fabricate a timing bar or a pass when a comparison is missing", () => {
    const html = renderDocumentationTable({
      ...scenario,
      native: { name: "unmeasured", language: "Rust", status: "not run" },
      libraries: [],
      variants: [],
    });
    const row = html
      .split('data-implementation="unmeasured"')[1]!
      .split("</tr>")[0]!;
    expect(row).not.toContain("n4-ledger-bar");
    expect(row).not.toContain('aria-label="Pass"');
  });
  it("uses the external basis or the native fallback and displays only that comparison", () => {
    const binding = {
      name: "binding",
      language: "Rust",
      status: "measured",
      referenceCheck: "fail" as const,
      nativeCheck: "pass" as const,
      nativeDelta: { value: 0, metric: "RMSE" },
      referenceDelta: { value: 2, metric: "RMSE" },
    };
    const external = renderDocumentationTable({
      ...scenario,
      variants: [binding],
    });
    const fallback = renderDocumentationTable({
      id: scenario.id,
      label: scenario.label,
      libraries: [],
      variants: [binding],
      ...(scenario.native && { native: scenario.native }),
    });
    expect(external).toContain('title="2 RMSE"');
    expect(external).not.toContain('title="0 RMSE"');
    expect(fallback).toContain("Native baseline");
    expect(fallback).toContain('title="0 RMSE"');
    expect(fallback).not.toContain('title="2 RMSE"');
  });
});

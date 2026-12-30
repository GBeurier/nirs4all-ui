import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { RunInspector, type RunInspectorProps, type RunVariant } from "./RunInspector.js";

const variant: RunVariant = {
  id: "A", task: "regression", label: "First chain", model: "PLS", steps: [], status: "ok",
  scores: { validation: 0, hiddenTest: 456 }, params: { n_components: 3 },
  explanation: ["Validation score recorded over five folds."],
};
const render = (overrides: Partial<RunInspectorProps> = {}) => renderToStaticMarkup(
  <RunInspector runId="run-1" name="Wheat" target="protein" holdout="24 samples"
    variants={[variant]} selectedId="A" onSelect={vi.fn()} onKeep={vi.fn()}
    scoreRefs={[{ key: "validation", label: "RMSE", metric: "rmse", partition: "validation", lowerIsBetter: true }]}
    {...overrides} />,
);

describe("RunInspector", () => {
  it("opens Explain with the selected variant, authorized scores and fitted settings", () => {
    const html = render();
    expect(html).toContain('aria-pressed="true">Explain');
    expect(html).toContain("Validation score recorded over five folds.");
    expect(html).toContain("n_components");
    expect(html).toContain("<dd>0</dd>");
    expect(html).not.toContain("456");
  });

  it("does not promote a failed or partial variant even if it carries an intermediate score", () => {
    for (const status of ["failed", "partial"] as const) {
      const html = render({ variants: [{ ...variant, status, error: "Fold 2 failed" }] });
      expect(html).toContain("Fold 2 failed");
      expect(html).toContain("0 of 1 completed");
      expect(html).not.toContain("Keep variant");
      expect(html).not.toContain("RMSE");
    }
  });

  it("does not silently substitute a different variant", () => {
    const html = render({ selectedId: "missing" });
    expect(html).toContain("Select a variant");
    expect(html).not.toContain("First chain");
  });
});

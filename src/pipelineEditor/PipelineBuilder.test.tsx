import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { CATALOG, KFOLD, pls } from "./__fixtures__/pipelines.js";
import { itemIdAt } from "./model.js";
import { PipelineBuilder, type PipelineBuilderProps, type PipelineInputs, type PipelineReview } from "./PipelineBuilder.js";

const inputs: PipelineInputs = {
  name: "Trial", target: "yield", targets: ["yield", "height"], training: "50 rows", holdout: "10 rows",
  sources: [{ id: "farm", label: "Farm records", detail: "3 columns", selected: true }],
};
const selector = {
  class: "sklearn.compose.ColumnTransformer",
  params: { transformers: [["words", { class: "sklearn.preprocessing.OneHotEncoder" }, ["breed"]]] },
};
const value = {
  pipeline: [
    { split: { class: "sklearn.model_selection.GroupKFold", params: { n_splits: 5 } }, group: "plant" },
    { branch: { by_source: true, steps: { farm: [selector] } } },
    { merge: { sources: "concat" } }, pls(2),
  ],
};
const review: PipelineReview = {
  inputs, document: value, validation: "5 folds by plant",
  columns: [{
    stepId: itemIdAt(["pipeline", 1, "branch", "steps", "farm", 0]),
    transformerIndex: 0, label: "Encode words", choices: ["breed", "site"],
  }],
  warnings: ["Two plants also occur in the retained test set."],
  routes: [
    { id: "py", label: "Python", status: "ready" },
    { id: "js", label: "Web", status: "blocked", reason: "Requires a Python host" },
    { id: "r", label: "R", status: "unqualified" },
  ],
};
const render = (props: Partial<PipelineBuilderProps> = {}) => renderToStaticMarkup(
  <PipelineBuilder catalog={CATALOG} value={value} onChange={vi.fn()} inputs={inputs}
    review={review} onExport={vi.fn()} onRun={vi.fn()} {...props} />,
);

describe("PipelineBuilder", () => {
  it("keeps the visual chain and displays named columns in a single source lane", () => {
    const html = render();
    expect(html).toContain("n4rack__cell");
    expect(html).toContain("Farm records");
    expect(html).toContain("Retained test · 10 rows");
    expect(html).toContain("Two plants also occur");
    expect(html).toContain("Encode words");
    expect(html).toContain('checked=""/>breed');
    expect(html).toContain('type="checkbox"/>site');
  });

  it("offers only reviewed routes and invalidates decisions on either snapshot change", () => {
    const html = render();
    expect(html).toContain('<button type="button">Export for Python');
    expect(html).toContain('disabled="">Export for Web');
    expect(html).toContain("Requires a Python host");
    expect(html).toContain('disabled="">Run on R');
    for (const props of [{ inputs: { ...inputs } }, { value: { ...value } }, { checking: true }]) {
      const stale = render(props);
      expect(stale).not.toContain("Export for Python");
      expect(stale).not.toContain("Encode words");
      expect(stale).toContain("No qualified route");
    }
  });

  it("suspends execution and export until an explicit split decision", () => {
    const splitChoice = {
      index: 0, reason: "Each plant occurs once",
      options: [{ label: "Use K-fold instead", step: { split: { class: KFOLD } } }],
    };
    const html = render({ review: { ...review, splitChoice } });
    expect(html).toContain("Each plant occurs once");
    expect(html).toContain("Python · decision required");
    expect(html).not.toContain("Python · ready");
    expect(html).toContain('<button type="button">Use K-fold instead');
    expect(html).toContain('disabled="">Export for Python');
    expect(html).toContain('disabled="">Run on Python');
    expect(render({ readOnly: true, review: { ...review, splitChoice } })).toContain('disabled="">Use K-fold instead');
    expect(render({ review: { ...review, splitChoice: { ...splitChoice, index: 1 } } }))
      .toContain('disabled="">Use K-fold instead');
  });
});

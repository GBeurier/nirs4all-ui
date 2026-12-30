import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { DatasetSpecBuilder, type DatasetSpecBuilderProps, type DatasetSpecLoad } from "./DatasetSpecBuilder.js";

const load: DatasetSpecLoad = {
  inputId: "first", text: "{}",
  partitions: [{
    id: "cal", count: 3, sources: [
      { id: "nir", shape: [3, 700], unit: "nm", signal: "absorbance", axis: ["2498", "1100"] },
      { id: "table", shape: [3, 2] },
    ],
    targets: ["Protein", "Fat"], sampleIds: { column: "Scan", values: ["02", "β"] },
  }, { id: "validation", count: 1, sources: [], targets: [] }],
  warnings: ["Owner warning"],
};
const props: DatasetSpecBuilderProps = {
  files: ["X.csv"], text: load.text, inputId: load.inputId, proposal: load.text,
  state: { status: "loaded", load },
  onFiles: vi.fn(), onCheck: vi.fn(), onClear: vi.fn(), onEdit: vi.fn(), onSave: vi.fn(),
};
const render = (overrides: Partial<DatasetSpecBuilderProps> = {}) =>
  renderToStaticMarkup(<DatasetSpecBuilder {...props} {...overrides} />);

describe("DatasetSpecBuilder", () => {
  it("shows owner partitions, axis order, targets, ID excerpts and warnings only for a current load", () => {
    const html = render();
    expect(html).toContain("cal · 3 samples");
    expect(html).toContain("nir · 3 × 700 · 2498 → 1100 nm · absorbance");
    expect(html).toContain("table · 3 × 2");
    expect(html).toContain("Scan · 02, β …");
    expect(html).toContain("Predict Protein, Fat");
    expect(html).toContain("validation · 1 sample");
    expect(html).toContain("No target");
    expect(html).toContain("Owner warning");
    expect(html).toContain('<button type="button">Save JSON</button>');
  });

  it("rejects stale inputs, edits, empty results and failures for export", () => {
    const cases: Partial<DatasetSpecBuilderProps>[] = [
      { inputId: "same-names-new-files" }, { text: "{} " },
      { state: { status: "loaded", load: { ...load, partitions: [] } } },
      { state: { status: "checking" } }, { state: { status: "error", message: "Invalid schema" } },
    ];
    for (const changes of cases) {
      const html = render(changes);
      expect(html).not.toContain("cal ·");
      expect(html).toContain('disabled="">Save JSON');
    }
    expect(render({ state: { status: "error", message: "Invalid schema" } })).toContain('role="alert">Invalid schema');
  });

  it("keeps decision actions disabled during manual edits", () => {
    const decisions = {
      proposals: [{ id: "role:x", kind: "role", target: "x", valueLabel: "features" }],
      onConfirm: vi.fn(),
    };
    expect(render({ decisions, text: "edited" })).toMatch(/disabled="" aria-label="Confirm role x"/);
    expect(render({ decisions })).not.toMatch(/disabled="" aria-label="Confirm role x"/);
  });

  it("clearing returns to file selection without exposing old results", () => {
    const html = render({ files: [] });
    expect(html).toContain('type="file"');
    expect(html).not.toContain("Save JSON");
    expect(html).not.toContain("cal ·");
  });
});

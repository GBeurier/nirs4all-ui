import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { ProjectPlayground, type PlaygroundProject, type ProjectPlaygroundProps } from "./ProjectPlayground.js";

const project: PlaygroundProject = {
  revision: "a", rowIds: ["scan-b", "scan-a"], selectedIds: ["scan-a"],
  dataset: {
    id: "farm", name: "Farm", sampleIds: ["cow", "cow"], partition: ["train", "test"],
    spectra: [[0, 1], [1, 0]], wavelengths: [1010, 1020], unit: "nm",
    targets: [{ name: "height", kind: "regression", values: [0, 1], unit: "cm" }],
  },
  sources: [{ id: "x", label: "NIR", steps: [] }], sourceId: "x", target: "height",
  training: "1 scan", holdout: "1 scan", decisions: ["Excluded weight in pounds"],
};
const render = (overrides: Partial<ProjectPlaygroundProps> = {}) => renderToStaticMarkup(
  <ProjectPlayground project={project} operators={[]} history={{ canUndo: false, canRedo: false, undo: vi.fn(), redo: vi.fn() }}
    onSource={vi.fn()} onTarget={vi.fn()} onSteps={vi.fn()} onSelection={vi.fn()} onPreview={vi.fn()}
    transfer={{ project, send: vi.fn() }} {...overrides} />,
);

describe("ProjectPlayground", () => {
  it("accepts multiple observations of a sample and preserves the active target unit and test scope", () => {
    const html = render();
    expect(html).toContain("height (cm)");
    expect(html).toContain("Retained test · 1 scan");
    expect(html).toContain("Excluded weight in pounds");
    expect(html).toContain('<button type="button">Send to pipeline');
  });

  it("requires the requested source and target and aligned row identities", () => {
    for (const change of [{ target: "yield" }, { sourceId: "absent" }, { rowIds: ["same", "same"] },
      { dataset: { ...project.dataset, partition: ["train"] } }]) {
      const html = render({ project: { ...project, ...change } });
      expect(html).toContain('role="alert"');
      expect(html).not.toContain("n4pg-pipeline");
      expect(html).toContain('disabled="">Send to pipeline');
    }
  });

  it("refuses ragged spectra, a truncated matrix and mismatched preview axes", () => {
    for (const spectra of [[[1], [1, 2]], { rows: 2, cols: 2, data: new Float32Array(3) }]) {
      const dataset = { ...project.dataset, spectra };
      expect(render({ project: { ...project, dataset } })).toContain('disabled="">Send to pipeline');
    }
    const result = { spectra: [[1, 2]], wavelengths: [1], rows: [0] };
    expect(render({ preview: { project, result } })).toContain("preview axis is invalid");
  });

  it("blocks malformed mappings and does not apply stale approvals to a new snapshot", () => {
    const result = { spectra: [[1, 2]], wavelengths: [1, 2], rows: [2] };
    expect(render({ preview: { project, result } })).toContain("Preview rows do not match");
    const html = render({ project: { ...project, revision: "b" }, preview: { project, result } });
    expect(html).not.toContain("Preview rows do not match");
    expect(html).toContain('disabled="">Send to pipeline');
  });
});

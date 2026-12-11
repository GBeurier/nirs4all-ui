import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PipelineRunOverview } from "./PipelineRunOverview.js";
import type { PipelineRunPoint } from "./pipelineRunPoints.js";

const base = { scenario: "nm-to-cm-1", dataset: "nm-to-cm-1-density-false", language: "Python", version: "1.6.0" };
const runs: PipelineRunPoint[] = [
  { ...base, archive: "ref.n4a", implementation: "astropy · spectral", role: "Reference", baseline: true },
  { ...base, archive: "cpp.n4a", implementation: "n4m", role: "Native C++", comparison: "astropy", outcome: "pass",
    metric: "Max absolute spectral difference", reportedMetric: "Max absolute spectral difference", difference: 2.5e-13 },
  { ...base, archive: "py.n4a", implementation: "n4m (Python SDK)", role: "Binding", comparison: "n4m C++", outcome: "fail",
    metric: "Max absolute spectral difference", difference: 0.5 },
];

describe("PipelineRunOverview", () => {
  const html = renderToStaticMarkup(<PipelineRunOverview runs={runs} onSelect={() => {}} />);

  it("states the conclusion in words for readers of the chart", () => {
    expect(html).toContain("2 of 3 archived n4a pipeline runs were compared with a recorded comparator: 1 pass, 1 fail.");
    expect(html).toContain("Largest difference 0.5 (Max absolute spectral difference).");
  });

  it("names the execution mode and the precision of the data table", () => {
    expect(html).toContain("<caption>Archived n4a pipeline runs</caption>");
    expect(html).toContain("rounded to three significant digits");
    expect(html).toContain("A dash means not recorded.");
    expect(html).toContain('aria-label="Archived run measurements"');
    expect(html).toContain('<th scope="row">');
    expect(html).toContain('<svg width="660" height="300" aria-hidden="true">');
    expect(renderToStaticMarkup(<PipelineRunOverview runs={runs} onSelect={() => {}} mode="CLI" />))
      .toContain("<caption>Archived CLI runs</caption>");
  });

  it("does not claim a comparison when no run recorded one", () => {
    const unchecked = renderToStaticMarkup(<PipelineRunOverview runs={runs.slice(0, 1)} onSelect={() => {}} />);
    expect(unchecked).toContain("1 archived n4a pipeline run. No run has a recorded comparison.");
  });

  it("uses the supplied runs without adding filters or a second table in chart-only mode", () => {
    const compared = [...runs, { ...runs[2]!, archive: "warning", scenario: "wide", outcome: "warning" }];
    const chart = renderToStaticMarkup(<PipelineRunOverview runs={compared} onSelect={() => {}} mode="campaign" chartOnly />);
    expect(chart).toContain("3 of 4 campaign runs were compared with a recorded comparator: 1 pass, 1 fail, 1 warning.");
    expect(chart).not.toContain("archived");
    expect(chart).not.toContain("<select");
    expect(chart).not.toContain("<table");
  });
});

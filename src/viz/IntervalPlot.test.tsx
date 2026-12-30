import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { IntervalPlot, type ReportedInterval } from "./IntervalPlot.js";

const plot = (...intervals: ReportedInterval[]) => renderToStaticMarkup(
  <IntervalPlot title="Measurement ranges" xLabel="nm" intervals={intervals} />,
);

describe("IntervalPlot", () => {
  it("uses supplied quartiles and supports constant data", () => {
    const svg = plot({ label: "Y", min: -4, max: 8, quartiles: [-1, 0, 5] });
    expect(svg).toContain("quartiles -1, 0, 5");
    expect(svg).toContain("<rect");
    expect(plot({ label: "Y", min: 2, max: 2, quartiles: [2, 2, 2] })).not.toContain("NaN");
  });
  it("aligns a shared coordinate across ranges", () => {
    const svg = plot({ label: "A", min: 400, max: 700 }, { label: "B", min: 700, max: 1000 });
    expect(svg).toContain('x2="349.5"');
    expect(svg).toContain('x1="349.5"');
    expect(svg).not.toContain("<rect");
  });
  it("rejects incoherent summaries", () => {
    expect(() => plot({label: "A", min: 1, max: 5, quartiles: [0, 2, 3]})).toThrow(RangeError);
    expect(() => plot({label: "A", min: 1, max: NaN})).toThrow(RangeError);
  });
});

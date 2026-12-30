import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BinnedDistribution } from "./BinnedDistribution.js";

const plot = (edges: number[], counts: number[]) => renderToStaticMarkup(
  <BinnedDistribution edges={edges} counts={counts} xLabel="Mass (g)" title="Mass distribution"
    reference={{ value: 1, label: "Median" }} />,
);
describe("BinnedDistribution", () => {
  it("uses supplied nonzero edges, preserves empty bins and locates the reference", () => {
    const svg = plot([-1, 0, 1, 2], [4, 0, 5]);
    expect(svg).toContain("9 across 3 bins from -1 to 2");
    expect(svg).toContain("0 – 1 · 0");
    expect(svg).toContain("Median");
    expect(plot([3, 4], [0])).not.toContain("Median");
  });
  it("rejects malformed, uneven or fractional inputs", () => {
    for (const edges of [[0, 1], [1, 1, 2], [0, NaN, 2], [1, 2, 4]]) {
      expect(() => plot(edges, [1, 2])).toThrow(RangeError);
    }
    expect(() => plot([0, 1], [1.2])).toThrow(RangeError);
  });
});

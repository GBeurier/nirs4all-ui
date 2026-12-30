import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CorrelationProfile } from "./CorrelationProfile.js";

const plot = (axis: number[], values: (number | null)[], marker = 2) => renderToStaticMarkup(
  <CorrelationProfile title="Target" xLabel="Channel" axis={axis} values={values} marker={marker} />,
);

describe("CorrelationProfile", () => {
  it("keeps the fixed signed scale and does not invent a point at an unsampled reference", () => {
    const svg = plot([3, 1], [-0.1, 0.1]);
    expect(svg).toContain("Reference at 2.");
    expect(svg).toContain(">-1</text>");
    expect(svg).toContain(">1</text>");
    expect(svg).not.toContain("<circle");
    expect(plot([3, 4], [1, -1])).not.toContain("Reference at");
  });
  it("does not bridge gaps and keeps isolated measurements", () => {
    const svg = plot([1, 2, 3, 4, 5], [0, null, NaN, 0.3, -0.2]);
    expect(svg).toContain("3 signed coefficients");
    expect(svg).toContain("<circle");
    expect(svg).not.toContain("NaN");
  });
  it("refuses mismatched coordinates and invalid coefficients", () => {
    expect(() => plot([2, 3], [0.1])).toThrow(RangeError);
    expect(() => plot([NaN], [0])).toThrow(RangeError);
    expect(() => plot([1], [1.01])).toThrow(RangeError);
  });
});

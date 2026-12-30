import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Sparkline } from "./Sparkline.js";

it("keeps gaps on descending axes and centers constant signals", () => {
  const chart = renderToStaticMarkup(<Sparkline x={[5,4,3,2,1]} y={[1,1,null,1,1]} label="Median" />);
  expect(chart).toContain('aria-label="Median"');
  expect(chart).toContain("M238.00,22.00L179.00,22.00M61.00,22.00L2.00,22.00");
  expect(renderToStaticMarkup(<Sparkline x={[1]} y={[null]} label="Missing" />)).toBe("");
});

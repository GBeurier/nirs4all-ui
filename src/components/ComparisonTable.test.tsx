import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ComparisonTable } from "./ComparisonTable.js";

it("aligns cells by id and compares quantities only within a row", () => {
  const html = renderToStaticMarkup(<ComparisonTable
    caption="Compare" corner="Property"
    items={[{ id: "b", header: "B" }, { id: "a", header: "A" }]}
    sections={[{ id: "one", title: "Dimensions", rows: [
      { id: "n", label: "Rows", cells: { a: { amount: 10, content: "ten" }, b: { amount: 5, content: "five" } } },
      { id: "p", label: "Features", cells: { b: { amount: 1000, content: "many" } } },
    ] }]}
  />);
  expect(html).toContain('scope="rowgroup"');
  expect(html.indexOf("five")).toBeLessThan(html.indexOf("ten"));
  expect(html).toContain("width:50%");
  expect(html).toContain("<td>—</td>");
});

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { N4A_LOCAL_HOST_HREF, N4aInspectorDemo } from "./N4aInspectorDemo.js";

describe("N4aInspectorDemo showroom", () => {
  it("links to the real local-file host and labels the fixture as synthetic", () => {
    const html = renderToStaticMarkup(<N4aInspectorDemo />);
    expect(N4A_LOCAL_HOST_HREF).toBe("./n4a-inspector/index.html");
    expect(html).toContain('href="./n4a-inspector/index.html"');
    expect(html).toContain("Inspect a local .n4a file");
    expect(html).toContain("synthetic presentation fixture");
  });

  it("uses real contract identifiers and declares no invented feature", () => {
    const html = renderToStaticMarkup(<N4aInspectorDemo />);
    expect(html).toContain("nirs4all.n4a.container.v1");
    expect(html).not.toContain("zip64");
    expect(html).toContain("Opaque: 1");
  });
});

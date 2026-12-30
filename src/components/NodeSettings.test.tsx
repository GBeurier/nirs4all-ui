import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import fixture from "../nodeRegistry/__fixtures__/n4m_manifest_trimmed.json" with { type: "json" };
import {
  acceptsSetting, describeMethodNodes, nodeInputs, resolveNode,
  type N4mManifest, type NodeDescription,
} from "../nodeRegistry/index.js";
import { NodePicker, NodeSettings } from "./NodeSettings.js";

const nodes = describeMethodNodes(fixture as N4mManifest);

describe("node descriptions", () => {
  it("uses the same manifest entries for the picker and every settings panel", () => {
    const picker = renderToStaticMarkup(<NodePicker nodes={nodes} reference="" onPick={() => {}} />);
    expect(nodes).toHaveLength(fixture.methods.filter(m => m.node_kinds.length).length);
    for (const { ref, params } of nodes) {
      expect(picker).toContain(ref);
      const html = renderToStaticMarkup(<NodeSettings nodes={nodes} reference={ref} values={{}} onEdit={() => {}} />);
      expect(html).toContain("Unqualified");
      for (const param of params) expect(html).toContain(`aria-label="${param.name}"`);
    }
  });

  it("resolves only explicit unambiguous aliases and retains canonical priority", () => {
    const snv = { ref: "n4m:preprocessing.scatter.snv", aliases: ["n4m.SNV"], params: [] };
    const other = { ...snv, ref: "other" };
    expect(resolveNode([snv], "n4m.SNV")).toBe(snv);
    expect(resolveNode([snv, other], "n4m.SNV")).toBeUndefined();
    expect(resolveNode([snv, { ...other, aliases: [snv.ref] }], snv.ref)).toBe(snv);
    expect(resolveNode(nodes, "n4m.SNV")).toBeUndefined();
  });

  it("shows owner input conditions with defaults and overrides", () => {
    const node: NodeDescription = {
      ref: "n4m:preprocessing.orthogonalization.epo",
      inputs: { y: "optional", groups: "optional", external_parameter: "optional", draws: "none" },
      params: [{ name: "differences", default: "regression" }],
      required_when: [
        { input: "groups", parameter: "differences", values: ["groups"] },
        { input: "y", parameter: "differences", values: ["regression", "design"] },
      ],
    };
    expect(nodeInputs(node, {})).toContainEqual(["y", "required"]);
    expect(Object.fromEntries(nodeInputs(node, { differences: "groups" }))).toEqual({
      y: "optional", groups: "required", external_parameter: "optional",
    });
  });

  it("preserves explicit false, unsupported values, unknown keys and host-only settings", () => {
    const node: NodeDescription = { ref: "example", params: [
      { name: "enabled", forms: [{ type: "bool" }], default: true },
      { name: "count", forms: [{ type: "int" }] }, { name: "callable" },
    ] };
    const values = { enabled: false, count: "old", extra: 0 };
    const html = renderToStaticMarkup(
      <NodeSettings nodes={[node]} reference="example" values={values} onEdit={() => {}} />,
    );
    expect(html).toContain('value="false" selected=""');
    expect(html).toContain("Unsupported value <code>old</code>");
    expect(html).toContain("Unknown setting · extra <code>0</code>");
    expect(html).toContain("Host editor required");
  });

  it("checks bounds, array items and precision without coercion", () => {
    const items = { type: "int", min: 0, max: 2 } as const;
    expect(acceptsSetting({ type: "list", items }, [0, 2])).toBe(true);
    for (const invalid of [-1, 1.5, 3, "1", null, Infinity]) {
      expect(acceptsSetting({ type: "list", items }, [invalid])).toBe(false);
    }
    expect(acceptsSetting({ type: "int" }, 2 ** 53)).toBe(false);
    expect(acceptsSetting({ type: "float" }, 1.0000000000000002)).toBe(true);
    expect(acceptsSetting({ type: "enum", choices: ["A"] }, "a")).toBe(false);
  });
});

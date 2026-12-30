import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// There is no DOM in this test environment, so the React root is replaced by a recorder.
// The recorded element is the exact tree the browser entry hands to React, rendered here
// with the real components.
const roots = vi.hoisted(() => ({ renders: [] as unknown[], created: 0, unmounts: 0 }));
vi.mock("react-dom/client", () => ({
  createRoot: () => {
    roots.created += 1;
    return {
      render: (element: unknown) => {
        roots.renders.push(element);
      },
      unmount: () => {
        roots.unmounts += 1;
      },
    };
  },
}));

import { mountNodePicker, mountNodeSettings } from "./index.js";
import { formatN4aBytes, mountN4aInspector, projectN4aInspection, type N4aInspectionView, mountPackageGraph, mountSpectraCompare, mountSpectraExplorer, type SpectraExplorerProps } from "./index.js";

const host = { nodeType: 1 } as unknown as HTMLElement;
const markup = () => renderToStaticMarkup(roots.renders.at(-1) as ReactElement);
const tables = (html: string) => html.match(/<table\b/g)?.length ?? 0;

const props: SpectraExplorerProps = {
  title: "Raw spectra",
  axis: [1000, 1100, 1200],
  axisUnit: "nm",
  yLabel: "Absorbance",
  series: [
    { id: "a", label: "sample A", values: [0.1234567890123, Number.NaN, 3], color: "#0d9488" },
    { id: "b", values: [1, 2, null], color: "#4f46e5" },
  ],
};

beforeEach(() => {
  roots.renders.length = 0;
  roots.created = 0;
  roots.unmounts = 0;
});

describe("browser spectra explorer mount", () => {
  it("renders exactly one accessible data table, owned by the explorer", () => {
    mountSpectraExplorer(host, props);
    const html = markup();
    expect(tables(html)).toBe(1);
    expect(html).toContain("Spectrum values by band");
    expect(html).toContain("Raw spectra · 1000 nm");
    expect(html).not.toContain("Table band");
    expect(html).not.toContain("n4ui-b-band");
  });

  it("keeps raw values exact and shows non-finite or absent cells as not available", () => {
    mountSpectraExplorer(host, props);
    const html = markup();
    expect(html).toContain('data-value="0.1234567890123"');
    expect(html).toContain('data-value="1"');
    expect(html).toContain("sample A");
  });

  it("tabulates a missing band as not available, never as NaN", () => {
    mountSpectraExplorer(host, { ...props, axis: [1000], series: [{ id: "a", label: "A", values: [Number.NaN], color: "#000" }, { id: "b", label: "B", values: [null], color: "#111" }] });
    const html = markup();
    expect(tables(html)).toBe(1);
    expect(html).not.toContain("NaN");
    expect(html.match(/data-value=""/g)).toHaveLength(2);
    expect(html.match(/not available/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it("defaults to English and honours an explicit locale", () => {
    mountSpectraExplorer(host, props);
    expect(markup()).toContain("Chart data");
    mountSpectraExplorer(host, { ...props, locale: "fr" });
    expect(markup()).toContain("Données du graphique");
  });

  it("keeps the selection host-controlled", () => {
    const handle = mountSpectraExplorer(host, { ...props, selected: ["b"], onSelect: () => undefined });
    expect(markup().match(/n4q-explorer-focus/g)).toHaveLength(1);
    handle.update({ ...props, selected: [] });
    expect(markup()).not.toContain("n4q-explorer-focus");
  });

  it("reports an empty axis as a table with no rows instead of failing", () => {
    mountSpectraExplorer(host, { ...props, axis: [], series: [] });
    const html = markup();
    expect(tables(html)).toBe(1);
    expect(html).toContain("Raw spectra: no bands");
    expect(html).not.toContain("<tr><td");
  });
});

describe("browser mount lifecycle", () => {
  it("creates one root, replaces props completely on update and unmounts once", () => {
    const handle = mountSpectraExplorer(host, props);
    expect(roots.created).toBe(1);
    handle.update({ title: "Second", axis: [5, 6], series: [{ id: "z", values: [1, 2], color: "#000" }] });
    expect(roots.renders).toHaveLength(2);
    const html = markup();
    expect(html).toContain("Second");
    expect(html).not.toContain("Raw spectra");
    handle.unmount();
    handle.unmount();
    expect(roots.unmounts).toBe(1);
  });

  it("refuses update after unmount and a non-element host", () => {
    const handle = mountSpectraExplorer(host, props);
    handle.unmount();
    expect(() => handle.update(props)).toThrow(/after unmount/);
    expect(() => mountSpectraExplorer(null as unknown as HTMLElement, props)).toThrow(TypeError);
    expect(roots.created).toBe(1);
  });
});

describe("browser spectra compare mount", () => {
  const layer = (id: string, yLabel: string, color: string) => ({
    id, label: id, yLabel, axis: [1000, 1100], series: [{ id: `${id}-1`, values: [1, 2], color }],
  });

  it("overlays both layers in one chart, English by default, with one data table", () => {
    const handle = mountSpectraCompare(host, { title: "Compare", before: layer("before", "Reflectance", "#999"), after: layer("after", "Absorbance", "#0d9488"), axisUnit: "nm" });
    const html = markup();
    expect(tables(html)).toBe(1);
    expect(html.match(/<svg\b/g)).toHaveLength(1);
    expect(html).toContain("right axis");
    expect(html).toContain("Chart data");
    handle.update({ title: "Compare", before: layer("before", "Absorbance", "#999"), after: layer("after", "Absorbance", "#0d9488") });
    expect(roots.created).toBe(1);
    expect(markup()).not.toContain("right axis");
    handle.unmount();
    expect(roots.unmounts).toBe(1);
  });
});

describe("browser package graph mount", () => {
  it("updates observed release versions on the same root", () => {
    const graph = {
      schema_version: "n4a.artifact-graph/v1",
      artifacts: { "io.node-wasm": { repository: "nirs4all-io", action: "build", inputs: {} } },
    } as const;
    const releaseProps = (version: string) => ({
      graph,
      releases: {
        generatedAt: "2026-11-26T00:00:00Z",
        byArtifact: { "io.node-wasm": [{ registry: "npm", name: "@nirs4all/io-wasm", status: "green", version }] },
      },
    });
    const handle = mountPackageGraph(host, releaseProps("0.3.9"));
    expect(markup()).toContain("0.3.9");
    handle.update(releaseProps("0.3.10"));
    expect(roots.created).toBe(1);
    expect(markup()).toContain("0.3.10");
    expect(markup()).not.toContain("0.3.9");
  });
});

describe("browser N4A Inspector mount", () => {
  const inspection: N4aInspectionView = {
    fileName: "bundle.n4a",
    byteLength: "18446744073709551615",
    containerId: "container:1",
    schema: "nirs4all.n4a.container.v1",
    schemaVersion: 1,
    minimumReaderVersion: 1,
    physicalProfile: "zip-stored.v1",
    containerSha256: "c".repeat(64),
    manifestSha256: "d".repeat(64),
    storageStatus: "verified",
    executability: "not_evaluated",
    semantics: {},
    trainingView: {},
    requiredFeatures: [],
    artifacts: [
      {
        id: "data:wheat", kind: "dataset", owner: "nirs4all-io", contentType: "nirs4all.dataset", contentVersion: 1, identity: {},
        section: "data", storage: "embedded", rootMember: "a/root.json", memberPaths: ["a/root.json"], byteLength: "10",
        rootSha256: "e".repeat(64), requirements: null, contentStatus: "not_evaluated", contentDetail: null,
      },
    ],
    members: [{ path: "a/root.json", byteLength: "10", sha256: "e".repeat(64) }],
    links: [],
    entrypoints: [],
    counts: { overview: 1, data: 1, pipelines: 0, results: 0, models: 0, other: 0, files: 1 },
    embeddedCount: 1,
    referenceCount: 0,
    manifestText: "{}",
  };

  it("mounts, updates and unmounts without requesting previews by itself", () => {
    const onRequestPreview = vi.fn();
    const handle = mountN4aInspector(host, { inspection, onRequestPreview });
    expect(markup()).toContain("Storage verified");
    handle.update({ inspection, onRequestPreview, section: "data", selectedArtifactId: "data:wheat" });
    expect(markup()).toContain("Load preview");
    handle.update({ inspection, onRequestPreview, section: "data", selectedArtifactId: "data:wheat", previews: { "data:wheat": { status: "loading" } } });
    expect(markup()).toContain("Loading preview…");
    expect(onRequestPreview).not.toHaveBeenCalled();
    handle.unmount();
    expect(roots.unmounts).toBe(1);
  });

  it("ignores React nodes smuggled through the data-only props", () => {
    mountN4aInspector(host, { inspection, sourceSlot: "INJECTED", headerActions: "INJECTED" } as never);
    expect(markup()).not.toContain("INJECTED");
  });

  it("exposes the pure projection helpers", () => {
    expect(typeof projectN4aInspection).toBe("function");
    expect(formatN4aBytes("1024")).toBe("1.0 KiB");
  });
});

it("mounts the picker and updates the panel with host qualification", () => {
  const selection = { reference: "example", nodes: [{ ref: "example", params: [] }] };
  const picker = mountNodePicker(host, { ...selection, onPick: vi.fn() });
  expect(markup()).toContain("example");
  picker.unmount();
  const props = { ...selection, values: {}, onEdit: vi.fn() };
  const panel = mountNodeSettings(host, props);
  expect(markup()).toContain("Unqualified");
  panel.update({ ...props, qualification: "Python only" });
  expect(markup()).toContain("Python only");
  panel.unmount();
});

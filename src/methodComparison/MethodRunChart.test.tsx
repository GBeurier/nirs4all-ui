import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MethodRunChart } from "./MethodRunChart.js";
import {
  chartLanes, chartRows, differenceScale, groupClose, placeMarks, ratioScale, type MethodRunMark, type MethodRunSeries,
} from "./methodRunChart.js";

const python = { id: "python", label: "Python", iconSrc: "python.svg", unit: "builds" };
const series: MethodRunSeries[] = [
  { id: "anchor", label: "Portable n4m C++", role: "anchor", roleLabel: "Portable C++ anchor", baseline: true },
  { id: "reference", label: "astropy · spectral", role: "reference", roleLabel: "Canonical reference" },
  { id: "py", label: "Python", detail: "Portable", role: "binding", roleLabel: "n4m binding", group: python },
  { id: "py-cuda", label: "Python", detail: "CUDA build", role: "binding", roleLabel: "n4m binding", group: python,
    note: "CUDA build. This record does not confirm GPU dispatch." },
];
const modes = [{ id: "cli", label: "CLI" }, { id: "sdk", label: "n4a" }];
const difference = (id: string, item: string, fixture: string, value: number, outcome: MethodRunMark["outcome"] = "pass", mode = "cli"): MethodRunMark =>
  ({ id, series: item, mode, fixture, panel: "difference", value, outcome });
const marks: MethodRunMark[] = [
  difference("r1", "reference", "a", 2.5e-13),
  difference("p1", "py", "a", 0), difference("p2", "py", "b", 0), difference("c1", "py-cuda", "a", 0),
  difference("c2", "py-cuda", "b", 0.5, "fail"),
  { id: "p1", series: "py", mode: "cli", fixture: "a", panel: "time", value: 16, clock: "cli" },
];

describe("method run chart model", () => {
  it("collapses a group of builds into one row and expands it on request", () => {
    expect(chartRows(series, new Set()).map(row => row.id)).toEqual(["anchor", "reference", "group:python"]);
    expect(chartRows(series, new Set(["python"])).map(row => row.id)).toEqual(["anchor", "reference", "py", "py-cuda"]);
    expect(chartRows(series.slice(0, 3), new Set()).map(row => row.id)).toEqual(["anchor", "reference", "py"]);
  });

  it("merges only exactly equal values of one lane and keeps every host id", () => {
    const collapsed = chartLanes(chartRows(series, new Set()), modes, marks);
    const group = collapsed.find(lane => lane.row.id === "group:python" && lane.mode.id === "cli")!;
    expect(group.marks.difference.map(mark => [mark.value, mark.members.map(member => member.id)]))
      .toEqual([[0, ["p1", "p2", "c1"]], [0.5, ["c2"]]]);
    const expanded = chartLanes(chartRows(series, new Set(["python"])), modes, marks);
    expect(expanded.find(lane => lane.row.id === "py-cuda" && lane.mode.id === "cli")!.marks.difference
      .map(mark => mark.members.length)).toEqual([1, 1]);
    expect(expanded.find(lane => lane.row.id === "py" && lane.mode.id === "sdk")!.marks.difference).toEqual([]);
  });

  it("keeps exact zeros apart from the logarithmic difference axis", () => {
    const scale = differenceScale([0, 1e-15, 1e-9], 400);
    expect(scale.zero).toBeDefined();
    expect(scale.x(0)).toBeLessThan(scale.zero!.to);
    expect(scale.x(1e-15)).toBeGreaterThan(scale.zero!.to);
    expect(scale.x(1e-9)).toBeGreaterThan(scale.x(1e-15));
    expect(scale.ticks.map(tick => tick.label)).toContain("0");
    expect(differenceScale([0, 0], 400).ticks.map(tick => tick.label)).toEqual(["0"]);
    const signed = differenceScale([-1e-3, 0, 1e-6], 400);
    expect(signed.x(-1e-3)).toBeLessThan(signed.x(0));
  });

  it("places 1× on the time axis and orders faster to the left", () => {
    const scale = ratioScale([0.25, 16], 400);
    expect(scale.ticks.some(tick => tick.value === 1)).toBe(true);
    expect(scale.x(0.25)).toBeLessThan(scale.reference!);
    expect(scale.x(16)).toBeGreaterThan(scale.reference!);
  });

  it("separates close values vertically without moving them horizontally", () => {
    const lane = chartLanes(chartRows(series, new Set(["python"])), modes, [
      difference("x1", "py", "a", 1e-12), difference("x2", "py", "b", 1.01e-12), difference("x3", "py", "c", 1.02e-12),
    ]).find(item => item.row.id === "py" && item.mode.id === "cli")!;
    const scale = differenceScale([1e-12, 1.02e-12], 400);
    const placed = placeMarks(groupClose(lane.marks.difference, scale), scale);
    expect(placed.every(item => !item.mark.range)).toBe(true);
    expect(new Set(placed.map(item => item.offset)).size).toBe(3);
    placed.forEach(item => expect(item.x).toBe(scale.x(item.mark.low)));
  });

  it("groups many close values into a range mark of one outcome and keeps rarer outcomes apart", () => {
    const close = [1, 1.01, 1.02, 1.03, 1.04].map((value, index) => difference(`v${index}`, "py", `f${index}`, value * 1e-12));
    const lane = chartLanes(chartRows(series, new Set(["python"])), modes, [...close, difference("w", "py", "g", 1.015e-12, "warning")])
      .find(item => item.row.id === "py" && item.mode.id === "cli")!;
    const scale = differenceScale([1e-15, 1e-9], 400);
    const shown = groupClose(lane.marks.difference, scale);
    const range = shown.find(mark => mark.range)!;
    expect(range.members.map(member => member.id)).toEqual(["v0", "v1", "v2", "v3", "v4"]);
    expect([range.low, range.high]).toEqual([1e-12, 1.04e-12]);
    expect(shown.at(-1)).toMatchObject({ outcome: "warning", range: false });
  });
});

describe("MethodRunChart", () => {
  const html = renderToStaticMarkup(<MethodRunChart series={series} modes={modes} marks={marks} baselineLabel="portable C++"
    differenceLabel="Maximum absolute error" clocks={[{ id: "cli", label: "CLI paired clocks" }]} selected={["c2"]}
    context={["Time ratios are recorded for CLI only."]} />);

  it("states how many values are shown and merged", () => {
    expect(html).toContain("Runs against portable C++");
    expect(html).toContain("6 recorded values in 3 rows; 2 repeated values share 1 numbered mark.");
    expect(html).toContain("Time ratios are recorded for CLI only.");
  });

  it("labels every mark for assistive technology and keeps one tab stop per panel", () => {
    expect(html).toContain('aria-label="Python · 2 builds, CLI, 3 comparisons on a, b: difference 0, pass"');
    expect(html).toContain("16× the portable C++ time, CLI paired clocks");
    expect(html.match(/tabindex="0"/g)).toHaveLength(2);
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("Python: show its 2 builds");
  });

  it("marks lanes without a recorded value and the baseline row", () => {
    expect(html).toContain("not recorded");
    expect(html).toContain("Baseline · Portable C++ anchor");
    expect(html).toContain(">baseline<");
  });

  it("shows one measurement at a time with a switch on a narrow layout", () => {
    const narrow = renderToStaticMarkup(<MethodRunChart series={series} modes={modes} marks={marks} baselineLabel="portable C++"
      initialWidth={390} />);
    expect(narrow).toContain('aria-label="Measurement"');
    expect(narrow).not.toContain("Time ÷ portable C++ time");
  });
});

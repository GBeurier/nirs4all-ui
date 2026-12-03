import { comparisonRows, compactMeasurement, escapeHtml, implementationIdentity, timingHelp } from "./documentationTable.js";
import { pairedSpeed } from "./measurementDisplay.js";
import type { ComparisonCheck, ComparisonMeasurement, ComparisonScenario } from "./types.js";

interface Series {
  label: string;
  values: number[];
  hardware?: ComparisonScenario;
}

interface SummaryRow {
  role: string;
  row: ComparisonMeasurement;
  delta: Map<string, Series>;
  score: Map<string, Series>;
  time: Map<string, Series>;
  ratio: Map<string, Series>;
  checked: Record<ComparisonCheck, number>;
}

const roles = ["Reference", "Native", "Native C ABI", "Third-party", "Binding", "Native variant"];

function identity(row: ComparisonMeasurement) {
  return [row.implementationName ?? row.name, row.language, row.version, row.symbol];
}

function record(groups: Map<string, Series>, scope: unknown[], label: string, value: number, hardware?: ComparisonScenario) {
  if (!Number.isFinite(value)) return;
  const key = JSON.stringify(scope);
  const series: Series = groups.get(key) ?? { label, values: [], ...(hardware && { hardware }) };
  series.values.push(value);
  groups.set(key, series);
}

export function summarizeComparisons(scenarios: readonly ComparisonScenario[], nonReplayable = false) {
  const results = new Map<string, SummaryRow>();
  scenarios.forEach((scenario, index) => {
    const protocol = scenario.comparisonProtocol ?? index;
    for (const { role, row, label, difference, comparator, outcome } of comparisonRows(scenario, nonReplayable)) {
      const key = JSON.stringify([label, identity(row)]);
      const group = results.get(key) ?? {
        role: label, row, delta: new Map(), score: new Map(), time: new Map(), ratio: new Map(),
        checked: { pass: 0, fail: 0, informational: 0, unavailable: 0 },
      };
      const recorded = outcome ?? (row.status === "pass" ? "pass" : row.status === "fail" || row.status === "failure" ? "fail" : undefined);
      if (recorded) group.checked[recorded]++;
      if (comparator && difference) {
        const name = comparator.implementationName ?? comparator.name;
        record(group.delta, [protocol, identity(comparator), difference.metric],
          `${difference.metric} · vs ${name}`, difference.value);
      }
      if (row.score) record(group.score, [protocol, row.score.metric], row.score.metric, row.score.value);
      if (scenario.hardware?.source === "local" && ["reference", "native", "library"].includes(role)
          && row.executionRoute !== "native_c_abi" && row.milliseconds !== undefined
          && row.timingScope && row.statistic) {
        const { cpu, os, logicalCpus, threadsPerCell, concurrentCells } = scenario.hardware;
        const timing = [protocol, cpu, os, logicalCpus, threadsPerCell, concurrentCells, row.timingScope, row.statistic];
        record(group.time, timing, `${row.timingScope} · ${row.statistic}`, row.milliseconds, scenario);
        const ratio = pairedSpeed(row, comparator);
        if (ratio !== undefined && comparator)
          record(group.ratio, [...timing, identity(comparator)], "Speed factor", ratio);
      }
      results.set(key, group);
    }
  });
  return [...results.values()].sort((a, b) => roles.indexOf(a.role) - roles.indexOf(b.role) || a.row.name.localeCompare(b.row.name));
}

function largestSeries(groups: Map<string, Series>) {
  return [...groups.values()].sort((a, b) => b.values.length - a.values.length)[0];
}

function statistics(groups: Map<string, Series>, unit = ""): string {
  const series = largestSeries(groups);
  if (!series) return '<span class="n4-ledger-empty" aria-label="Not recorded">—</span>';
  const n = series.values.length;
  const mean = series.values.reduce((total, x) => total + x / n, 0);
  const variance = n < 2 ? undefined : series.values.reduce((total, x) => total + (x - mean) ** 2 / (n - 1), 0);
  const scope = groups.size > 1 ? ` · ${groups.size - 1} other ${groups.size === 2 ? "group" : "groups"}` : "";
  return `<span title="${escapeHtml(`Mean ${mean}${unit}${variance === undefined ? "" : ` · Sample variance ${variance}${unit ? unit + "²" : ""}`} · ${series.label}`)}">${compactMeasurement(mean)}${unit}</span>`
    + `<small>${variance === undefined ? "" : `Var ${compactMeasurement(variance)}${unit ? unit + "²" : ""} · `}n = ${n}${scope}</small>`
    + (unit === " ms" ? "" : `<small>${escapeHtml(series.label)}</small>`);
}

function status(row: SummaryRow) {
  if (row.role === "Reference") return '<span class="n4-summary-state">Reference</span>';
  const { pass, fail, informational, unavailable } = row.checked;
  const note = [pass && `${pass} passed`, fail && `${fail} failed`, informational && `${informational} with caveats`, unavailable && `${unavailable} unavailable`].filter(Boolean).join(" · ");
  const word = fail ? "Failed" : informational ? "Caveat" : unavailable ? "Incomplete" : pass ? "Passed" : "Pending";
  return `<span class="n4-summary-state is-${word.toLowerCase()}" title="${escapeHtml(note || word)}">${word}</span>`
    + (note ? `<small>${note}</small>` : "");
}

export function renderComparisonSummary(scenarios: readonly ComparisonScenario[], nonReplayable = false): string {
  const rows = summarizeComparisons(scenarios, nonReplayable);
  if (!rows.length) return '<p>No comparison results were recorded for this selection.</p>';
  const hardware = rows.flatMap(row => [...row.time.values()].map(series => series.hardware!));
  const hardwareDescriptions = new Map(hardware.map(scenario => [JSON.stringify(scenario.hardware), scenario]));
  const timing = [...hardwareDescriptions.values()].map(scenario => timingHelp(scenario)).join("");
  return `<div class="n4-ledger n4-comparison-summary"><div class="n4-ledger-scroll" role="region" aria-label="Comparison summary" tabindex="0">
    <table aria-label="Comparison summary"><thead><tr><th scope="col">Implementation</th><th scope="col">Difference</th>
    <th scope="col">Score</th><th scope="col">Local time ${timing}</th><th scope="col">Result</th></tr></thead>
    <tbody>${rows.map((entry) => {
      const name = entry.row.implementationName ?? entry.row.name;
      const ratio = largestSeries(entry.ratio);
      const factor = ratio ? ratio.values.reduce((total, x) => total + x / ratio.values.length, 0) : undefined;
      return `<tr data-implementation="${escapeHtml(name)}" class="${entry.role === "Reference" ? "role-reference" : entry.role.startsWith("Native") && entry.role !== "Native variant" ? "role-native" : ""}">
      <th scope="row">${implementationIdentity(name, entry.row)}<small class="n4-summary-role">${entry.role}</small></th>
      <td class="n4-ledger-num">${statistics(entry.delta)}</td><td class="n4-ledger-num">${statistics(entry.score)}</td>
      <td class="n4-ledger-num">${statistics(entry.time, " ms")}${factor === undefined ? "" : `<small title="Mean matched-run speed factor">${compactMeasurement(factor)}×</small>`}</td>
      <td>${status(entry)}</td></tr>`;
    }).join("")}</tbody></table></div></div>`;
}

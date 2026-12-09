import { compareImplementationRoles, comparisonRows, compactMeasurement, escapeHtml, implementationIdentity, timingHelp } from "./documentationTable.js";
import { archivedTimingLabel, callableIdentity, comparatorLabel, fullIdentity, pairedSpeed } from "./measurementDisplay.js";
import { isDefaultBinding, nativeCppRun } from "./evidence.js";
import { canonicalBaseline, isExactAgreement, referenceTimingPair, type NativeAgreement } from "./canonicalReference.js";
import type { CanonicalReference, ComparisonCheck, ComparisonMeasurement, ComparisonScenario } from "./types.js";

interface Series {
  label: string;
  values: number[];
  hardware?: ComparisonScenario;
  /** Complete identity of the comparator, for the tooltip. */
  detail?: string;
  priority?: number;
  archived?: boolean;
}

interface SummaryRow {
  role: string;
  row: ComparisonMeasurement;
  delta: Map<string, Series>;
  score: Map<string, Series>;
  time: Map<string, Series>;
  timeChange: Map<string, Series>;
  referenceTimeRatio: Map<string, Series>;
  isBaseline: boolean;
  explicitlyPending: boolean;
  checked: Record<ComparisonCheck, number>;
  /** Recorded checks by the comparator they were measured against. */
  against: Map<string, number>;
  /** Times this row was the measured comparator of another row, outside the canonical reference. */
  compared: number;
  reviewedLimits: string[];
  /** Informational checks whose own row carries an external warning. */
  externalWarnings: number;
  /** Distinct owner notes of the grouped rows. A single note describes the group only when they agree. */
  notes: Set<string>;
  /** Checks against the C++ run, measured separately from the verdict against the canonical reference. */
  native: NativeAgreement[];
}

function summaryRow(role: string, row: ComparisonMeasurement): SummaryRow {
  return {
    role, row, delta: new Map(), score: new Map(), time: new Map(), timeChange: new Map(), isBaseline: false, explicitlyPending: false,
    referenceTimeRatio: new Map(),
    checked: { pass: 0, fail: 0, informational: 0, unavailable: 0 }, against: new Map(), compared: 0, reviewedLimits: [],
    externalWarnings: 0, notes: new Set(), native: [],
  };
}

function identity(row: ComparisonMeasurement) {
  return [row.implementationName ?? row.name, row.language, row.version, row.symbol,
    row.executionHost, row.standaloneControl, row.comparisonProfile];
}

function record(
  groups: Map<string, Series>, scope: unknown[], label: string, value: number, hardware?: ComparisonScenario,
  detail?: string, priority?: number, archived?: boolean,
) {
  if (!Number.isFinite(value)) return;
  const key = JSON.stringify(scope);
  const series: Series = groups.get(key) ?? { label, values: [], ...(hardware && { hardware }), ...(detail && { detail }), ...(priority && { priority }), ...(archived && { archived }) };
  series.values.push(value);
  groups.set(key, series);
}

export function summarizeComparisons(
  scenarios: readonly ComparisonScenario[], nonReplayable = false, executionMode: "native" | "n4a" = "native",
  canonical?: CanonicalReference,
) {
  const results = new Map<string, SummaryRow>();
  const sdk = executionMode === "n4a";
  if (canonical) {
    const expected = scenarios.some(scenario => scenario.canonicalReferenceOperand === "reference"
      && !scenario.reference?.standaloneControl);
    results.set("reference", summaryRow("Reference", { ...canonical.measurement,
      status: expected ? "Run not recorded" : "Not used in this scope" }));
  }
  scenarios.forEach((scenario, index) => {
    const protocol = scenario.comparisonProtocol ?? index;
    const reference = nonReplayable || scenario.reference?.standaloneControl ? undefined : scenario.reference;
    const timingBaseline = canonical
      ? canonicalBaseline(scenario, sdk) : reference ?? (sdk ? scenario.native : nativeCppRun(scenario));
    const rows = comparisonRows(scenario, nonReplayable, sdk, canonical);
    const comparators = new Set(rows.flatMap(item => !item.canonicalEdge && item.comparator ? [item.comparator] : []));
    for (const { role, row, label, difference, comparator, outcome, canonicalEdge, native } of rows) {
      if (executionMode === "native" && label === "Binding" && !isDefaultBinding(row)) continue;
      if (canonical && ["Python registry", "Native C++ output"].includes(label)) continue;
      const independentlyMeasured = Boolean(outcome || difference);
      if (canonical && !independentlyMeasured && scenario.executed !== false
          && (["Third-party", "Scientific control", "Native variant", "C ABI check"].includes(label)
            || (label === "Native C++" && row.executionRoute !== "native_c_abi"))
          && !comparators.has(row)) continue;
      const bindingRoute = label === "Binding" ? row.bindingRoute : undefined;
      const rowKey = identity(row);
      if (label === "Third-party") rowKey[3] = callableIdentity(row.symbol);
      const key = canonical && role === "reference" ? "reference"
        : label === "Native C++" ? "native-cpp"
        : JSON.stringify([label, bindingRoute ?? rowKey]);
      const { executionHost: _host, note: _note, ...implementation } = row;
      const group = results.get(key) ?? summaryRow(label, label === "Native C++" ? implementation : row);
      const recorded = outcome ?? (canonical ? undefined : row.status === "fail" || row.status === "failure" ? "fail"
        : label !== "Binding" && label !== "Python registry" && row.status === "pass" ? "pass" : undefined);
      group.notes.add(row.note ?? "");
      group.explicitlyPending ||= scenario.executed === false;
      if (native) group.native.push(native);
      if (recorded) {
        group.checked[recorded]++;
        if (recorded === "informational" && row.externalWarning) group.externalWarnings++;
        const operand = canonical && canonicalEdge ? canonical.measurement : comparator;
        if (operand) {
          const against = canonical && canonicalEdge ? operand.implementationName ?? operand.name : comparatorLabel(operand);
          group.against.set(against, (group.against.get(against) ?? 0) + 1);
        }
      }
      if (comparators.has(row)) group.compared++;
      if (recorded === "fail" && label !== "Native variant") {
        const limit = row.reviewedReferenceLimit ?? ((role === "native" || (sdk && row === scenario.native))
          ? scenario.reviewedLimit : undefined);
        if (limit) group.reviewedLimits.push(limit);
      }
      if (row === timingBaseline) {
        group.isBaseline = true;
        if (canonical) group.row.status = row.status;
      }
      if (comparator && difference) {
        // The canonical reference names its own edges. A recorded check names the comparator it was measured against.
        const operand = canonical && canonicalEdge ? canonical.measurement : comparator;
        const name = canonical && canonicalEdge ? operand.implementationName ?? operand.name : comparatorLabel(operand);
        const routeIdentity = bindingRoute && [row.comparisonProfile, callableIdentity(row.symbol), row.name, row.version];
        const description = `${difference.metric} · vs ${name}`;
        record(group.delta, [protocol, identity(operand), difference.metric, difference.tolerance, difference.acceptance, routeIdentity],
          routeIdentity ? `${description} · ${row.name}` : description, difference.value, undefined,
          fullIdentity(operand.implementationName ?? operand.name, operand));
      }
      if (row.score) record(group.score, [protocol, row.score.metric], row.score.metric, row.score.value);
      const archived = row.timingSource === "archive";
      const local = !archived && scenario.hardware?.source === "local" && ["reference", "native", "library"].includes(role)
        && label !== "Binding" && label !== "Python registry";
      if ((archived || local) && row.milliseconds !== undefined) {
        const { cpu, os, logicalCpus, threadsPerCell, concurrentCells } = scenario.hardware ?? {};
        const timing = archived ? ["archive", index, row.timingScope]
          : [row.timingScope && row.statistic ? protocol : index, cpu, os, logicalCpus, threadsPerCell, concurrentCells, row.timingScope, row.statistic];
        const description = archived ? archivedTimingLabel(row)
          : [row.timingScope, row.statistic].filter(Boolean).join(" · ") || "Recorded local time";
        record(group.time, timing, description, row.milliseconds, local ? scenario : undefined,
          archived ? scenario.label : undefined, archived ? -1 : undefined, archived);
        if (role === "reference" && row === timingBaseline && canonical?.kind !== "native") {
          const pair = referenceTimingPair(scenario, row);
          if (pair)
            record(group.referenceTimeRatio, pair.key, "vs n4m C++", pair.multiplier, undefined,
              `Reference elapsed time divided by C++ elapsed time for each matched run · ${pair.scope}`, pair.priority, pair.archived);
        }
        const ratio = local ? pairedSpeed(row, timingBaseline) : undefined;
        if (ratio !== undefined && timingBaseline && row.timingScope && row.statistic && row !== timingBaseline)
          record(group.timeChange, [...timing, identity(canonical?.measurement ?? timingBaseline)],
            `vs ${canonical?.measurement.implementationName ?? timingBaseline.name}`, (1 / ratio - 1) * 100);
      }
      results.set(key, group);
    }
  });
  return [...results.values()].sort((a, b) => compareImplementationRoles(a.role, b.role) || a.row.name.localeCompare(b.row.name));
}

function largestSeries(groups: Map<string, Series>) {
  return [...groups.values()].sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0)
    || b.values.length - a.values.length)[0];
}

function statistics(groups: Map<string, Series>, unit = ""): string {
  const series = largestSeries(groups);
  if (!series) return '<span class="n4-ledger-empty" aria-label="Not recorded">—</span>';
  function render(item: Series) {
    const n = item.values.length;
    const mean = item.values.reduce((total, x) => total + x / n, 0);
    const variance = n < 2 ? undefined : item.values.reduce((total, x) => total + (x - mean) ** 2 / (n - 1), 0);
    const statistic = item.archived ? "Archived run" : "Mean";
    const approximate = item.archived && unit === "×" ? "≈" : "";
    return `<span title="${escapeHtml(`${item.archived ? "" : "Mean "}${mean}${unit}${variance === undefined ? "" : ` · Sample variance ${variance}${unit ? unit + "²" : ""}`} · ${item.label}${item.detail ? ` (${item.detail})` : ""}`)}">${approximate}${compactMeasurement(mean)}${unit}</span>`
      + `<small>${variance === undefined ? "" : `Var ${compactMeasurement(variance)}${unit ? unit + "²" : ""} · `}${item.archived ? statistic : `n = ${n}`}</small>`
      + (unit === " ms" ? "" : `<small>${escapeHtml(item.label)}</small>`);
  }
  const other = [...groups.values()].filter(item => item !== series);
  return render(series) + (other.length
    ? `<details class="n4-summary-series"><summary>${other.length} more ${other.length === 1 ? "measurement" : "measurements"}</summary>`
      + other.map(item => "<div>" + render(item) + "</div>").join("") + "</details>"
    : "");
}

function status(row: SummaryRow) {
  if (row.row.referenceOtherVersion && !Object.values(row.checked).some(Boolean))
    return '<span class="n4-summary-state" title="Recorded with a different release of the same reference implementation">Different version</span>';
  if (row.row.status === "Not used in this scope") return '<span class="n4-summary-state">Not used in this scope</span>';
  if (row.row.status === "Run not recorded")
    return `<span class="n4-summary-state is-pending">${row.row.status}</span>`;
  if (row.role === "Reference") return row.row.standaloneControl
    ? '<span class="n4-summary-state">Outside SDK</span>'
    : '<span class="n4-summary-state">Reference</span>';
  const { pass, fail, informational, unavailable } = row.checked;
  if (row.compared && !pass && !fail && !informational && !unavailable)
    return `<span class="n4-summary-state" title="${row.compared} recorded ${row.compared === 1 ? "check was" : "checks were"} measured against this row.">${row.row.analyticalControl ? "Scientific control" : "Scenario comparator"}</span>`;
  // Each informational check is read from its own row. An external warning is not a limit of the comparison.
  const warned = Math.min(row.externalWarnings, informational);
  const limited = informational - warned;
  const note = [pass && `${pass} passed`, fail && `${fail} outside tolerance`,
    warned && `${warned} external warning${warned === 1 ? "" : "s"}`,
    limited && `${limited} limited comparison${limited === 1 ? "" : "s"}`,
    unavailable && `${unavailable} unavailable`].filter(Boolean).join(" · ");
  if (row.isBaseline && !note) return '<span class="n4-summary-state">Reference</span>';
  const reviewed = fail > 0 && fail === row.reviewedLimits.length;
  const word = reviewed ? "Partial" : fail ? "Failed" : unavailable ? "Incomplete"
    : warned ? "Limited" : pass ? "Passed" : informational ? "Limited" : row.explicitlyPending ? "Pending" : "No comparison";
  const caption = reviewed ? pass ? "Partially validated" : "Documented divergence"
    : word === "Limited" && warned > 0 && !limited ? "External warning" : word;
  const against = [...row.against].map(([name, count]) => `${count} vs ${name}`).join(", ");
  // The note of the first grouped scenario states that scenario's bit identity. It cannot describe a group whose notes differ.
  const scenarioNote = row.notes.size > 1 ? undefined : row.row.note;
  const profileNote = row.row.comparisonProfile && scenarioNote;
  const explanation = [...new Set(row.reviewedLimits), scenarioNote, note, against && `Checked ${against}`]
    .filter(Boolean).join(" · ");
  return `<span class="n4-summary-state is-${word.toLowerCase()}" title="${escapeHtml(explanation || caption)}">${caption}</span>`
    + (note ? `<small>${note}</small>` : "")
    + (profileNote ? `<small>${escapeHtml(profileNote)}</small>` : "") + nativeDisclosure(row.native);
}

/** The check against the C++ run is its own fact. It is disclosed beside, never instead of, the verdict against the reference. */
function nativeDisclosure(agreements: readonly NativeAgreement[]): string {
  if (!agreements.length) return "";
  const count = (outcome: ComparisonCheck) => agreements.filter(item => item.outcome === outcome).length;
  const [pass, fail, informational, unavailable] = (["pass", "fail", "informational", "unavailable"] as const).map(count) as [number, number, number, number];
  const total = agreements.length;
  const exact = agreements.every(isExactAgreement);
  const comparators = [...new Set(agreements.map(item => comparatorLabel(item.comparator)))];
  const names = comparators.join(", ");
  // The visible label names its comparator when there is one, so that it cannot be read as a result against the reference.
  const bitwise = exact && (fail > 0 || pass === total);
  const verdict = fail ? bitwise ? "Not bit-identical" : "Outside tolerance"
    : pass ? bitwise ? "Bit-identical" : "Within tolerance" : "Limited comparison";
  const link = !fail && !pass ? "with" : bitwise ? "to" : "of";
  const label = `${verdict}${comparators.length === 1 ? ` ${link} ${names}` : ""} · ${fail || pass || total} of ${total}`;
  const unrecorded = total - pass - fail - informational - unavailable;
  const counts = [pass && `${pass} ${exact ? "bit-identical" : "within tolerance"}`, fail && `${fail} ${exact ? "not bit-identical" : "outside tolerance"}`,
    informational && `${informational} limited`, unavailable && `${unavailable} unavailable`, unrecorded && `${unrecorded} without a verdict`]
    .filter(Boolean).join(" · ");
  const values = agreements.flatMap(item => item.difference && Number.isFinite(item.difference.value) ? [item.difference] : []);
  // Differences in another metric are not comparable, so the largest one is stated only for a single metric.
  const largest = new Set(values.map(value => value.metric)).size === 1
    ? values.reduce((most, value) => value.value > most.value ? value : most) : undefined;
  const detail = [`Against ${names}, measured separately from the verdict against the reference${exact ? " (tolerance 0)" : ""}`, counts,
    largest && `largest difference ${largest.value} ${largest.metric}`].filter(Boolean).join(" · ");
  const glyph = fail ? "≠" : pass ? "=" : "≈";
  return `<details class="n4-ledger-result n4-summary-native"><summary class="n4-ledger-badge is-neutral" title="${escapeHtml(detail)}">`
    + `<span aria-hidden="true">${glyph}</span> <span class="n4-ledger-outcome-label">${escapeHtml(label)}</span></summary><div>${escapeHtml(detail)}</div></details>`;
}

export function renderComparisonSummary(
  scenarios: readonly ComparisonScenario[], nonReplayable = false, executionMode: "native" | "n4a" = "native",
  canonical?: CanonicalReference,
): string {
  const rows = summarizeComparisons(scenarios, nonReplayable, executionMode, canonical);
  if (!rows.length) return '<p>No comparison results were recorded for this selection.</p>';
  if ((executionMode === "native" || canonical) && canonical?.kind !== "native" && !rows.some(entry => entry.role === "Native C++")) {
    rows.splice(rows.filter(entry => entry.role === "Reference").length, 0,
      summaryRow("Native C++", { name: "n4m", language: "C++", status: "Run not recorded" }));
  }
  const hardware = rows.flatMap(row => [...row.time.values()].flatMap(series => series.hardware ? [series.hardware] : []));
  const hardwareDescriptions = new Map(hardware.map(scenario => [JSON.stringify(scenario.hardware), scenario]));
  const timing = [...hardwareDescriptions.values()].map(scenario => timingHelp(scenario)).join("");
  return `<div class="n4-ledger n4-comparison-summary"><div class="n4-ledger-scroll" role="region" aria-label="Comparison summary" tabindex="0">
    <table aria-label="Comparison summary"><thead><tr><th scope="col">Implementation</th><th scope="col">Difference${canonical ? " vs comparator" : ""}</th>
    <th scope="col">Score</th><th scope="col">Time (ms) ${timing}</th><th scope="col" title="Change in elapsed time relative to the reference. Positive means slower.">Δ time</th><th scope="col">Result</th></tr></thead>
    <tbody>${rows.map((entry) => {
      const name = entry.row.implementationName ?? entry.row.name;
      // A baseline is 0% only when another implementation was timed against it.
      const timeChange = entry.isBaseline && !entry.timeChange.size && (!canonical || entry.time.size)
          && rows.some(other => other !== entry && other.timeChange.size)
        ? '<span title="Timing baseline for this comparison">0%</span>' : statistics(entry.timeChange, "%");
      return `<tr data-implementation="${escapeHtml(name)}" class="${entry.role === "Reference" ? "role-reference" : entry.role.startsWith("Native") && !["Native variant", "Native C++ output"].includes(entry.role) ? "role-native" : ""}">
      <th scope="row">${implementationIdentity(entry.role === "Native C++" ? "n4m" : name, entry.row, entry.role === "Reference",
        entry.role === "Binding" || entry.role === "Python registry")}<small class="n4-summary-role">${entry.row.standaloneControl ? "Standalone control" : entry.role}</small></th>
      <td class="n4-ledger-num">${statistics(entry.delta)}</td><td class="n4-ledger-num">${statistics(entry.score)}</td>
      <td class="n4-ledger-num">${statistics(entry.time, " ms")}${entry.referenceTimeRatio.size
        ? `<div>${statistics(entry.referenceTimeRatio, "×")}</div>` : ""}</td><td class="n4-ledger-num">${timeChange}</td>
      <td>${status(entry)}</td></tr>`;
    }).join("")}</tbody></table></div></div>`;
}

export function renderComparisonFrame(
  scenarios: readonly ComparisonScenario[], nonReplayable: boolean, mode: "native" | "n4a",
  canonical?: CanonicalReference,
): string {
  const label = mode === "native" ? "CLI" : "n4a";
  const untimed = mode === "n4a" && !scenarios.some(scenario =>
    [scenario.native, scenario.reference, ...scenario.variants, ...scenario.libraries].some(row =>
      row?.milliseconds != null && (scenario.hardware?.source === "local" || row.timingSource === "archive")));
  return `<section class="n4-comparison-frame" data-mode="${mode}" aria-label="${label} comparisons"><h3>${label}</h3>`
    + (untimed && scenarios.length ? '<p class="n4-comparison-timing-note">No verified local pipeline timing for this selection.</p>' : "")
    + renderComparisonSummary(scenarios, nonReplayable, mode, canonical) + "</section>";
}

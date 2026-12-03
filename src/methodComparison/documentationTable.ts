import { languageIcons, shortName } from "./measurementDisplay.js";
/** Static scientific table for documentation hosts. All measures and checks come from the owner. */
import {
  comparatorRows,
  comparisonBasis,
  implementationType,
  roleTitles,
} from "./evidence.js";
import type {
  ComparisonMeasurement,
  ComparisonMetric,
  ComparisonScenario,
  ComparisonValue,
} from "./types.js";

const outcomes = {
  pass: ["✓", "Pass"],
  fail: ["×", "Fail"],
  informational: ["≈", "Info"],
  unavailable: ["–", "Unavailable"],
} as const;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function number(value: number): string {
  if (value === 0) return "0";
  const [mantissa, exponent] = value.toPrecision(5).split("e");
  const significant = String(Number(mantissa));
  return exponent
    ? `${significant}<span class="n4-ledger-exp">×10<sup>${Number(exponent).toString().replace("-", "−")}</sup></span>`
    : significant;
}

function compactMeasurement(value: number): string {
  const magnitude = Math.abs(value);
  return value !== 0 && (magnitude < 0.1 || magnitude >= 100_000)
    ? value.toExponential(1).replace("e+", "e")
    : value.toFixed(1);
}

function measured(
  value: ComparisonValue | undefined,
  format: (value: number) => string = compactMeasurement,
): string {
  if (!value)
    return '<span class="n4-ledger-empty" aria-label="Not recorded">—</span>';
  const rule =
    value.tolerance === undefined
      ? ""
      : ` · threshold ${value.acceptance === "minimum" ? "≥" : "≤"} ${value.tolerance}`;
  return (
    `<span title="${escapeHtml(value.value + " " + value.metric + rule)}">${format(value.value)}</span>` +
    `<small>${escapeHtml(value.metric)}</small>`
  );
}

function result(
  row: ComparisonMeasurement,
  outcome: ComparisonMeasurement["referenceCheck"],
  baseline: "reference" | "diagnostic" | undefined,
): string {
  const [glyph, caption] = baseline
    ? ["◆", baseline === "diagnostic" ? "Exploratory" : "Reference"]
    : outcome
      ? outcomes[outcome]
      : ["·", row.status.split(" · ")[0] || "Unrecorded"];
  const description = [row.status, row.note].filter(Boolean).join(" · ");
  return `<details class="n4-ledger-result"><summary aria-label="${escapeHtml(caption)}" title="${escapeHtml(description)}" class="n4-ledger-badge is-${outcome ?? "neutral"}"><span aria-hidden="true">${glyph}</span> <span class="n4-ledger-outcome-label">${escapeHtml(caption)}</span></summary><div>${escapeHtml(description)}</div></details>`;
}

type TableMode = "documentation" | "detail" | "quick";

function timingHelp(scenario: ComparisonScenario, scalingOnly = false): string {
  const hardware = scenario.hardware;
  const scaling = scenario.scaling;
  const configuration =
    scalingOnly && scaling
      ? [
          scaling.cpu,
          "Same binary, inputs and timing boundaries",
          "Ratio = one-CPU median divided by four-CPU median",
          scaling.fourCpuWorkersReported === 0
            ? "The separate runtime probe reported no OpenMP workers"
            : `${scaling.fourCpuWorkersReported} OpenMP workers reported by the separate runtime probe`,
          `Medians ${compactMeasurement(scaling.oneCpuMedianSeconds * 1000)} ms and ${compactMeasurement(scaling.fourCpuMedianSeconds * 1000)} ms`,
        ]
      : [
          hardware?.cpu,
          hardware?.os ? "OS " + hardware.os : undefined,
          hardware?.logicalCpus
            ? `${hardware.logicalCpus} logical CPUs available`
            : undefined,
          hardware?.threadsPerCell
            ? `${hardware.threadsPerCell} requested threads per case`
            : undefined,
          hardware?.concurrentCells
            ? `${hardware.concurrentCells} concurrent cases`
            : undefined,
          "Timing scope is listed in each implementation's outcome details",
        ];
  return `<details class="n4-ledger-timing"><summary aria-label="Timing hardware and protocol">?</summary>
    <ul>${configuration
      .filter(Boolean)
      .map((value) => `<li>${escapeHtml(value!)}</li>`)
      .join("")}</ul>
  </details>`;
}

function implementationIdentity(name: string, row?: ComparisonMeasurement): string {
  const icon = row?.language && languageIcons[row.language.toLowerCase()];
  const mark = icon
    ? `<i class="n4-lang lang-${icon}" aria-hidden="true"></i>`
    : "";
  const fullName = [name, row?.language, row?.version].filter(Boolean).join(" · ");
  const version = row?.version?.replace(/^engine /, "").split("+")[0];
  const info = [row?.language, version].filter(Boolean).join(" · ");
  const displayName = shortName(name).replace(/^Methods\b/, "n4m");
  return `<span class="n4-ledger-id" title="${escapeHtml(fullName)}">${mark}<span><b>${escapeHtml(displayName)}</b>${info ? `<small>${escapeHtml(info)}</small>` : ""}</span></span>`;
}

function parityTiming(
  scenario: ComparisonScenario,
  row: ComparisonMeasurement,
  baseline: ComparisonMeasurement | undefined,
  role: string,
): string {
  if (
    scenario.hardware?.source !== "local" ||
    role === "Binding" ||
    role === "Native variant" ||
    role === "Native C ABI" ||
    row.milliseconds == null
  ) return '<td class="n4-ledger-num">—</td>';
  const ratio = pairedSpeed(row, baseline);
  const time = ratio === undefined ? "" : `<small title="${ratio}× as fast">${compactMeasurement(ratio)}× as fast</small>`;
  return `<td class="n4-ledger-num"><span title="${row.milliseconds} ms">${compactMeasurement(row.milliseconds)} ms</span>${time}</td>`;
}

function pairedSpeed(row: ComparisonMeasurement, baseline?: ComparisonMeasurement) {
  return baseline?.milliseconds != null &&
    baseline.milliseconds > 0 &&
    row.milliseconds != null &&
    row.milliseconds > 0 &&
    row.timingScope &&
    row.timingScope === baseline.timingScope &&
    row.statistic === baseline.statistic
    ? baseline.milliseconds / row.milliseconds
    : undefined;
}

function meanAndStd(values: readonly number[]) {
  if (!values.length) return "—";
  const mean = values.reduce((total, x) => total + x / values.length, 0);
  if (values.length < 2) return compactMeasurement(mean);
  const deviation = Math.sqrt(
    values.reduce((total, x) => total + (x - mean) ** 2 / (values.length - 1), 0),
  );
  return `<span title="${mean} ± ${deviation}">${compactMeasurement(mean)} ± ${compactMeasurement(deviation)}</span> <small>n = ${values.length}</small>`;
}

interface ParitySummary {
  row: ComparisonMeasurement;
  baseline: ComparisonMeasurement;
  label: string;
  metric: string;
  protocol: string;
  deltas: number[];
  ratios: number[];
}

function addSummary(
  summaries: Map<string, ParitySummary>,
  protocol: string,
  row: ComparisonMeasurement,
  baseline: ComparisonMeasurement,
  label: string,
  difference: ComparisonValue,
  ratio: number | undefined,
) {
  const identity = (entry: ComparisonMeasurement) => [entry.name, entry.language, entry.version];
  const key = JSON.stringify([protocol, identity(row), identity(baseline), label, difference.metric]);
  const summary = summaries.get(key) ?? {
    row, baseline, label, metric: difference.metric, protocol, deltas: [], ratios: [],
  };
  summary.deltas.push(difference.value);
  if (ratio !== undefined) summary.ratios.push(ratio);
  summaries.set(key, summary);
}

/** Render all records for an operation in a single open table shared by docs and quick view. */
export function renderMethodTable(
  scenarios: readonly ComparisonScenario[],
  mode: TableMode = "documentation",
  metric: ComparisonMetric = "delta",
  nonReplayable = false,
): string {
  const summaries = new Map<string, ParitySummary>();
  const bodies = scenarios.map((scenario) => {
    const baseline = comparisonBasis(scenario);
    const primary = scenario.native;
    const externalBaseline = baseline?.row;
    const rows = comparatorRows(scenario).map(({ role, measurement: row }) => {
      const label =
        row.executionRoute === "native_c_abi" ? "Native C ABI" :
        role === "variant"
          ? implementationType(row) === "build" ? "Native variant" : "Binding"
          : role === "library" ? "Third-party" : roleTitles[role];
      const isReference = role === "reference";
      const isPrimary = row === primary;
      const isBaseline = row === externalBaseline;
      const againstNative =
        (role === "variant" && !row.primaryBinding) ||
        (role === "library" && nonReplayable);
      const gate = againstNative ? primary && "nativeCheck" : baseline?.gate;
      const comparator = againstNative ? primary : externalBaseline;
      const field = gate === "referenceCheck" ? "referenceDelta"
        : gate === "nativeCheck" ? "nativeDelta" : "diagnosticDelta";
      const showDifference = !isReference && (!isBaseline || againstNative);
      const outcome = gate && showDifference ? row[gate] : undefined;
      const difference = showDifference && gate ? row[field] : undefined;
      if (scenario.comparisonProtocol && comparator && difference && outcome) {
        const ratio = scenario.hardware?.source === "local" && (isPrimary || role === "library")
          ? pairedSpeed(row, comparator)
          : undefined;
        addSummary(summaries, scenario.comparisonProtocol, row, comparator, label, difference, ratio);
      }
      const timing = parityTiming(
        scenario,
        row,
        isPrimary || role === "library" ? comparator : undefined,
        label,
      );
      return `<tr data-implementation="${escapeHtml(row.name)}" class="role-${role}${outcome === "fail" ? " has-failure" : ""}">
        <th scope="row">${implementationIdentity(row.name, row)}${isReference && row.note ? `<small class="n4-ledger-case-note">${escapeHtml(row.note)}</small>` : ""}</th>
        <td><span class="n4-ledger-role">${label}</span></td>
        <td>${showDifference && comparator ? implementationIdentity(comparator.name, comparator) : "—"}</td>
        <td class="n4-ledger-num">${measured(difference)}</td>
        <td class="n4-ledger-num">${measured(row.score, number)}</td>
        ${timing}
        <td>${result(row, outcome, isReference ? baseline?.gate === "diagnosticCheck" ? "diagnostic" : "reference" : undefined)}</td>
      </tr>`;
    });
    const pairRows = (scenario.thirdPartyPairs ?? []).map(({ left, right, difference }) => {
      const libraries = [scenario.reference, ...scenario.libraries];
      const identity = (name: string) => implementationIdentity(
        name,
        libraries.find((row) => row?.name === name),
      );
      return `<tr class="role-library n4-ledger-pair"><th scope="row">${identity(left)}</th><td>Third-party pair</td><td>${identity(right)}</td>
        <td class="n4-ledger-num">${measured(difference)}</td><td>—</td><td>—</td><td>Exploratory</td></tr>`;
    });
    const notes = [
      scenario.seed != null ? `Dataset seed ${scenario.seed}` : "",
      scenario.algorithmSeed != null ? `Algorithm seed ${scenario.algorithmSeed}${scenario.seedPolicy === "fixed" ? " (fixed)" : ""}` : "",
      scenario.basisNote,
    ].filter(Boolean).join(" · ");
    const localTiming = scenario.hardware?.source === "local";
    const scaling = scenario.scaling;
    const timing = localTiming ? timingHelp(scenario) : "";
    const scale = scaling
      ? ` <small>${compactMeasurement(scaling.speedup)}× from 1 to 4 pinned CPUs ${timingHelp(scenario, true)}</small>`
      : "";
    const content = [...rows, ...pairRows].join("");
    return `<tbody data-scenario="${escapeHtml(scenario.id)}">
      <tr class="n4-ledger-case"><th scope="rowgroup" colspan="7">${escapeHtml(scenario.label)} ${timing}${scale}
        ${notes ? `<small>${escapeHtml(notes)}</small>` : ""}</th></tr>
      ${content || '<tr><td colspan="7">No implementation measurements recorded for this scenario.</td></tr>'}
    </tbody>`;
  }).join("");
  const protocols = new Map<string, ParitySummary[]>();
  for (const entry of summaries.values()) {
    if (entry.deltas.length < 2) continue;
    const rows = protocols.get(entry.protocol) ?? [];
    rows.push(entry);
    protocols.set(entry.protocol, rows);
  }
  const summary = protocols.size > 0
    ? `<tbody>
        <tr class="n4-ledger-case"><th scope="rowgroup" colspan="7">Across synthetic datasets · mean ± sample standard deviation</th></tr>
        ${[...protocols].map(([protocol, entries]) =>
          `<tr class="n4-ledger-protocol"><td colspan="7">${escapeHtml(protocol)}</td></tr>${entries.map(({ row, baseline, label, metric, deltas, ratios }) =>
            `<tr><th scope="row">${implementationIdentity(row.name, row)}</th>
              <td>${label}</td><td>${implementationIdentity(baseline.name, baseline)}</td>
              <td class="n4-ledger-num">${meanAndStd(deltas)}<small>${escapeHtml(metric)}</small></td>
              <td>—</td><td class="n4-ledger-num">${meanAndStd(ratios)}${ratios.length ? "<small>Speed factor</small>" : ""}</td><td>—</td></tr>`,
          ).join("")}`,
        ).join("")}
      </tbody>`
    : "";
  const heading = (value: string, key: ComparisonMetric) =>
    `<th scope="col" class="n4-ledger-number-heading${metric === key ? " is-highlighted" : ""}">${value}</th>`;
  return `<div class="n4-ledger n4-ledger-${mode} focus-${metric}">
    <div class="n4-ledger-scroll" role="region" aria-label="All parity comparisons" tabindex="0">
      <table aria-label="All parity comparisons">
        <thead><tr><th scope="col">Implementation</th><th scope="col">Role</th><th scope="col">Compared with</th>
          ${heading("Difference", "delta")}${heading("Score", "score")}${heading("Local time", "time")}<th scope="col">Result</th></tr></thead>
        ${summary}${bodies}
      </table>
    </div>
  </div>`;
}

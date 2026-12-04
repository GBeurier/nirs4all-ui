import { compactReference, languageIcons, pairedSpeed, referenceName, shortName } from "./measurementDisplay.js";
import { canonicalBaseline, canonicalComparison } from "./canonicalReference.js";
/** Static scientific table for documentation hosts. All measures and checks come from the owner. */
import {
  bindingComparison,
  comparatorRows,
  comparisonBasis,
  implementationType,
  nativeCppRun,
  roleTitles,
} from "./evidence.js";
import type {
  ComparisonMeasurement,
  ComparisonMetric,
  ComparisonScenario,
  ComparisonValue,
  CanonicalReference,
} from "./types.js";

const outcomes = {
  pass: ["✓", "Pass"],
  fail: ["×", "Fail"],
  informational: ["≈", "Limited"],
  unavailable: ["–", "Unavailable"],
} as const;

export function escapeHtml(text: string): string {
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

export function compactMeasurement(value: number): string {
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
  missingComparison = false,
): string {
  const [glyph, caption] = baseline
    ? ["◆", baseline === "diagnostic" ? "Exploratory" : "Reference"]
    : outcome === "informational" && row.externalWarning
      ? ["≈", "External warning"]
      : outcome
      ? outcomes[outcome]
      : ["·", missingComparison ? "Comparison not recorded" : row.status.split(" · ")[0] || "Unrecorded"];
  const description = [row.status, row.note].filter(Boolean).join(" · ");
  return `<details class="n4-ledger-result"><summary aria-label="${escapeHtml(caption)}" title="${escapeHtml(description)}" class="n4-ledger-badge is-${outcome ?? "neutral"}"><span aria-hidden="true">${glyph}</span> <span class="n4-ledger-outcome-label">${escapeHtml(caption)}</span></summary><div>${escapeHtml(description)}</div></details>`;
}

type TableMode = "documentation" | "detail" | "quick";

const roles = ["Reference", "Native C++", "Third-party", "Binding", "Native variant", "Native",
  "Python registry", "Scientific control", "Standalone control", "C ABI check"];

export function compareImplementationRoles(left: string, right: string) {
  const rank = (role: string) => roles.includes(role) ? roles.indexOf(role) : roles.length;
  return rank(left) - rank(right);
}

export function timingHelp(scenario: ComparisonScenario, scalingOnly = false): string {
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

export function implementationIdentity(name: string, row?: ComparisonMeasurement, reference = false): string {
  const icon = row?.language && languageIcons[row.language.toLowerCase()];
  const mark = icon
    ? `<i class="n4-lang lang-${icon}" aria-hidden="true"></i>`
    : "";
  const fullName = [name, row?.symbol, row?.language, row?.version, row?.executionHost && `${row.executionHost} pipeline host`].filter(Boolean).join(" · ");
  const version = row?.version?.replace(/^engine /, "").split("+")[0];
  const info = [row?.language, version].filter(Boolean).join(" · ");
  const identity = reference && row ? compactReference(row) : undefined;
  const displayName = identity
    ? [identity.library, identity.method].filter(Boolean).join(" · ")
    : row?.symbol && row.executionRoute !== "native_c_abi" && implementationType(row) !== "build"
    ? referenceName(row.symbol.split("(")[0] ?? name)
    : shortName(name).replace(/^Methods\b/, "n4m").replace(/ libn4m$/, "");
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
    role === "Python registry" ||
    role === "Native variant"
  ) return '<td class="n4-ledger-num">—</td>';
  const ratio = row.statistic ? pairedSpeed(row, baseline) : undefined;
  const change = row === baseline ? 0 : ratio === undefined ? undefined : (1 / ratio - 1) * 100;
  const time = change === undefined ? "" : `<small title="Change in elapsed time relative to the baseline">${change === 0 ? "0" : compactMeasurement(change)}%</small>`;
  const elapsed = row.milliseconds == null ? "—" : `<span title="${row.milliseconds} ms">${compactMeasurement(row.milliseconds)} ms</span>`;
  return `<td class="n4-ledger-num">${elapsed}${time}</td>`;
}

export function comparisonRows(scenario: ComparisonScenario, nonReplayable = false, sdk = false, canonical?: CanonicalReference) {
  const basis = comparisonBasis(scenario);
  return comparatorRows(scenario).map(({ role, measurement: row }) => {
    const direct = row === nativeCppRun(scenario);
    const cppProbe = row.executionRoute === "native_c_abi";
    const label = row.bindingRoute === "registry_pls4all" ? "Python registry"
      : direct ? "Native C++"
      : cppProbe && implementationType(row) === "binding" ? "C ABI check"
      : role === "native" && row.language.toLowerCase() === "c++" ? "Native C++"
      : role === "native" && (row.primaryBinding || (sdk && canonical)) ? "Binding"
      : role === "variant" ? implementationType(row) === "build" ? "Native variant" : "Binding"
      : role === "library" ? "Third-party" : roleTitles[role];
    if (canonical) {
      if (row === canonicalBaseline(scenario, sdk) || (row.canonicalImplementation && !row.standaloneControl))
        return { role: "reference" as const, label: "Reference", row, comparator: undefined, outcome: undefined, difference: undefined };
      return {
        role: direct ? "native" as const : role === "reference" ? "library" as const : role,
        label: row.referenceOtherVersion ? "Other version"
          : role === "reference" ? row.standaloneControl ? "Standalone control"
            : row.analyticalControl ? "Scientific control" : "Third-party" : label,
        row,
        ...canonicalComparison(scenario, row, sdk),
      };
    }
    if (label === "Binding" || label === "Python registry") {
      const compared = bindingComparison(scenario, row, nonReplayable, sdk);
      const conformance = !compared && scenario.native && scenario.native !== row && row.nativeDelta;
      return { role, row, label, comparator: compared?.comparator ?? (conformance ? scenario.native : undefined),
        outcome: compared?.outcome, difference: compared?.difference ?? (conformance || undefined) };
    }
    const againstNative = (role === "variant" && !row.primaryBinding && !direct
      && (scenario.native || !row.referenceCheck)) || (role === "library" && nonReplayable);
    let gate = againstNative ? scenario.native && "nativeCheck" : basis?.gate;
    let comparator = againstNative ? scenario.native : basis?.row;
    if (row.diagnosticDelta && !row.referenceDelta && !row.nativeDelta) {
      const diagnostic = scenario.libraries.find(item => item.name === scenario.diagnosticReferenceName);
      if (diagnostic) {
        gate = "diagnosticCheck";
        comparator = diagnostic;
      }
    }
    const field = gate === "referenceCheck" ? "referenceDelta"
      : gate === "nativeCheck" ? "nativeDelta" : "diagnosticDelta";
    const comparing = role !== "reference" && (row !== basis?.row || againstNative);
    return {
      role: direct ? "native" as const : role, label, row,
      comparator: comparing ? comparator : undefined,
      outcome: comparing && gate ? row[gate] : undefined,
      difference: comparing && gate ? row[field] : undefined,
    };
  });
}

/** Render the individual run records in the full details view. */
export function renderMethodTable(
  scenarios: readonly ComparisonScenario[],
  mode: TableMode = "documentation",
  metric: ComparisonMetric = "delta",
  nonReplayable = false,
  canonical?: CanonicalReference,
): string {
  const bodies = scenarios.map((scenario) => {
    const basis = comparisonBasis(scenario);
    const timingBaseline = canonical
      ? canonicalBaseline(scenario)
      : (!nonReplayable && scenario.reference) || nativeCppRun(scenario);
    const rows = comparisonRows(scenario, nonReplayable, false, canonical)
      .sort((left, right) => compareImplementationRoles(left.label, right.label))
      .map(({ role, label, row, comparator, outcome, difference }) => {
      const isReference = role === "reference";
      const timing = parityTiming(scenario, row, timingBaseline, label);
      return `<tr data-implementation="${escapeHtml(row.name)}" class="role-${role}${outcome === "fail" ? " has-failure" : ""}">
        <th scope="row">${implementationIdentity(row.name, isReference && canonical ? canonical.measurement : row, isReference)}</th>
        <td><span class="n4-ledger-role">${label}</span></td>
        <td>${comparator ? implementationIdentity(comparator.name, comparator, comparator === scenario.reference) : "—"}</td>
        <td class="n4-ledger-num">${measured(difference)}</td>
        <td class="n4-ledger-num">${measured(row.score, number)}</td>
        ${timing}
        <td>${result(row, outcome, isReference && !row.canonicalImplementation
          ? basis?.gate === "diagnosticCheck" ? "diagnostic" : "reference" : undefined, Boolean(canonical))}</td>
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
      scenario.reviewedLimit,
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
  const heading = (value: string, key: ComparisonMetric) =>
    `<th scope="col" class="n4-ledger-number-heading${metric === key ? " is-highlighted" : ""}">${value}</th>`;
  return `<div class="n4-ledger n4-ledger-${mode} focus-${metric}">
    <div class="n4-ledger-scroll" role="region" aria-label="All parity comparisons" tabindex="0">
      <table aria-label="All parity comparisons">
        <thead><tr><th scope="col">Implementation</th><th scope="col">Role</th><th scope="col">Compared with</th>
          ${heading("Difference", "delta")}${heading("Score", "score")}${heading("Local time", "time")}<th scope="col">Result</th></tr></thead>
        ${bodies}
      </table>
    </div>
  </div>`;
}

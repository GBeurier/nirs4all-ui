import { archivedTimingLabel, compactReference, fullIdentity, languageIcons, pairedSpeed, referenceName, shortName } from "./measurementDisplay.js";
import { canonicalBaseline, canonicalComparison, nativeAgreement, nativeAgreementText, variantComparison, type NativeAgreement } from "./canonicalReference.js";
/** Static scientific table for documentation hosts. All measures and checks come from the owner. */
import {
  bindingComparison,
  comparatorRows,
  comparisonBasis,
  implementationType,
  isNativeCppOutput,
  nativeCppRun,
  roleTitles,
  type CheckOutcome,
  type ComparatorRole,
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
  if (value === 0) return "0";
  const magnitude = Math.abs(value);
  return magnitude < 0.1 || magnitude >= 100_000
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
  baseline: "reference" | "diagnostic" | "control" | undefined,
  missingComparison = false,
  native?: NativeAgreement,
): string {
  const [glyph, caption] = baseline
    ? ["◆", baseline === "diagnostic" ? "Exploratory" : baseline === "control" ? "Control" : "Reference"]
    : outcome === "informational" && row.externalWarning
      ? ["≈", "External warning"]
      : outcome
      ? outcomes[outcome]
      : ["·", missingComparison ? "Comparison not recorded" : row.status.split(" · ")[0] || "Unrecorded"];
  const description = [baseline === "control" && "Independent control · comparator for the recorded checks in this case",
    row.status, row.note, native && nativeAgreementText(native)].filter(Boolean).join(" · ");
  return `<details class="n4-ledger-result"><summary aria-label="${escapeHtml(caption)}" title="${escapeHtml(description)}" class="n4-ledger-badge is-${outcome ?? "neutral"}"><span aria-hidden="true">${glyph}</span> <span class="n4-ledger-outcome-label">${escapeHtml(caption)}</span></summary><div>${escapeHtml(description)}</div></details>`;
}

type TableMode = "documentation" | "detail" | "quick";

const roles = ["Reference", "Native C++", "Native C++ output", "Third-party", "Binding", "Native variant", "Native",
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

export function implementationIdentity(
  name: string, row?: ComparisonMeasurement, reference = false, binding = false,
): string {
  const icon = row?.language && languageIcons[row.language.toLowerCase()];
  const mark = icon
    ? `<i class="n4-lang lang-${icon}" aria-hidden="true"></i>`
    : "";
  const fullName = fullIdentity(name, row);
  const version = row?.version?.replace(/^engine /, "").split("+")[0];
  const info = [row?.language, version].filter(Boolean).join(" · ");
  const identity = reference && row ? compactReference(row) : undefined;
  // A binding keeps its product name. The callable symbol stays in the tooltip.
  const product = shortName(name).replace(/^Methods\b/, "n4m").replace(/ libn4m$/, "");
  const displayName = row?.executionRoute === "native_c_abi" && !row.implementationType
    && row.language.toLowerCase() === "c++"
    ? product === "Portable" ? "n4m · Portable" : product.startsWith("n4m") ? product : "n4m"
    : identity
    ? [identity.library, identity.method].filter(Boolean).join(" · ")
    : !binding && row?.symbol && row.executionRoute !== "native_c_abi" && implementationType(row) !== "build"
    ? referenceName(row.symbol.split("(")[0] ?? name)
    : product;
  return `<span class="n4-ledger-id" title="${escapeHtml(fullName)}">${mark}<span><b>${escapeHtml(displayName)}</b>${row?.comparisonProfile ? `<small>${escapeHtml(row.comparisonProfile)}</small>` : ""}${info ? `<small>${escapeHtml(info)}</small>` : ""}</span></span>`;
}

/** Roles whose elapsed time is not a separate measurement. */
const untimedRoles = ["Binding", "Python registry", "Native variant", "Native C++ output"];

function timingRatio(
  scenario: ComparisonScenario,
  row: ComparisonMeasurement,
  baseline: ComparisonMeasurement | undefined,
  role: string,
): number | undefined {
  return scenario.hardware?.source === "local" && !untimedRoles.includes(role) && row.statistic
    ? pairedSpeed(row, baseline) : undefined;
}

function parityTiming(
  scenario: ComparisonScenario,
  row: ComparisonMeasurement,
  baseline: ComparisonMeasurement | undefined,
  role: string,
  /** Another implementation was timed against this baseline. A lone 0% would be meaningless. */
  anchored: boolean,
): string {
  if (row.timingSource === "archive" && row.milliseconds != null)
    return `<td class="n4-ledger-num"><span title="${escapeHtml(archivedTimingLabel(row))}">${compactMeasurement(row.milliseconds)} ms</span></td>`;
  if (scenario.hardware?.source !== "local" || untimedRoles.includes(role))
    return '<td class="n4-ledger-num">—</td>';
  const ratio = timingRatio(scenario, row, baseline, role);
  const change = row === baseline ? anchored ? 0 : undefined : ratio === undefined ? undefined : (1 / ratio - 1) * 100;
  const time = change === undefined ? "" : `<small title="Change in elapsed time relative to the baseline">${change === 0 ? "0" : compactMeasurement(change)}%</small>`;
  const elapsed = row.milliseconds == null ? "—" : `<span title="${row.milliseconds} ms">${compactMeasurement(row.milliseconds)} ms</span>`;
  return `<td class="n4-ledger-num">${elapsed}${time}</td>`;
}

export interface ComparisonRow {
  role: ComparatorRole;
  label: string;
  row: ComparisonMeasurement;
  comparator?: ComparisonMeasurement | undefined;
  outcome?: CheckOutcome | undefined;
  difference?: ComparisonValue | undefined;
  /** False when the comparator is the measured comparator of this run, not the method's canonical reference. */
  canonicalEdge: boolean;
  /** The binding's own check against the C++ run, kept beside a verdict that was taken from the canonical reference. */
  native?: NativeAgreement | undefined;
}

type Comparison = Pick<ComparisonRow, "comparator" | "outcome" | "difference">;

export function comparisonRows(
  scenario: ComparisonScenario, nonReplayable = false, sdk = false, canonical?: CanonicalReference,
): ComparisonRow[] {
  const basis = comparisonBasis(scenario);
  /** The check the owner recorded between this row and the comparator it was measured against. */
  const recorded = (role: ComparatorRole, label: string, row: ComparisonMeasurement, direct: boolean): Comparison => {
    if (label === "Binding" || label === "Python registry") {
      const compared = bindingComparison(scenario, row, nonReplayable, sdk);
      const conformance = !compared && scenario.native && scenario.native !== row && row.nativeDelta;
      return { comparator: compared?.comparator ?? (conformance ? scenario.native : undefined),
        outcome: compared?.outcome, difference: compared?.difference ?? (conformance || undefined) };
    }
    const againstNative = (role === "variant" && !row.primaryBinding && !direct && !isNativeCppOutput(scenario, row)
      && (scenario.native || !row.referenceCheck)) || (role === "library" && nonReplayable
        && (!scenario.recordedComparator || Boolean(row.nativeCheck || row.nativeDelta)));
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
      comparator: comparing ? comparator : undefined,
      outcome: comparing && gate ? row[gate] : undefined,
      difference: comparing && gate ? row[field] : undefined,
    };
  };
  return comparatorRows(scenario).map(({ role, measurement: row }): ComparisonRow => {
    const direct = row === nativeCppRun(scenario);
    const cppProbe = row.executionRoute === "native_c_abi";
    const label = row.bindingRoute === "registry_pls4all" ? "Python registry"
      : direct ? "Native C++"
      : cppProbe && implementationType(row) === "binding" ? "C ABI check"
      : isNativeCppOutput(scenario, row) ? "Native C++ output"
      : role === "native" && row.language.toLowerCase() === "c++" ? "Native C++"
      : role === "native" && (row.primaryBinding || (sdk && canonical)) ? "Binding"
      : role === "variant" ? implementationType(row) === "build" ? "Native variant" : "Binding"
      : role === "library" ? "Third-party" : roleTitles[role];
    if (label === "Native variant")
      return { role, label, row, ...variantComparison(scenario, row), canonicalEdge: false };
    if (canonical) {
      if (row === canonicalBaseline(scenario, sdk) || (row.canonicalImplementation && !row.standaloneControl))
        return { role: "reference", label: "Reference", row, canonicalEdge: true };
      const edge: Comparison = canonicalComparison(scenario, row, sdk);
      // Show the comparator recorded for this scenario when it differs from the method's reference.
      const measured = edge.comparator && (edge.outcome || edge.difference)
        ? undefined : recorded(role, label, row, direct);
      // A binding is also compared with the independent witness when that was its only recorded check.
      const witness = scenario.libraries.find(item => item.name === scenario.diagnosticReferenceName);
      const witnessed: Comparison | undefined = witness && row !== witness && row.diagnosticDelta
        && !row.referenceDelta && !row.nativeDelta && !edge.outcome
        ? { comparator: witness, outcome: row.diagnosticCheck, difference: row.diagnosticDelta } : undefined;
      const independent = measured?.comparator;
      const verified = independent && (scenario.recordedComparator || independent === scenario.native
        || independent === nativeCppRun(scenario) || independent.analyticalControl || independent.standaloneControl
        || (scenario.diagnosticReferenceName !== undefined && independent.name === scenario.diagnosticReferenceName));
      const actual = verified && (measured.outcome || measured.difference) ? measured : witnessed;
      const canonicalEdge = !actual && Boolean(edge.comparator);
      // The reference verdict is the binding's result. Its separately measured check against the C++ run stays visible.
      const native = canonicalEdge && label === "Binding" && (edge.outcome || edge.difference)
        ? nativeAgreement(scenario, row, sdk) : undefined;
      return {
        role: direct ? "native" : role === "reference" ? "library" : role,
        label: row.referenceOtherVersion ? "Other version"
          : role === "reference" ? row.standaloneControl ? "Standalone control"
            : row.analyticalControl ? "Scientific control"
              : row.executionRoute === "native_c_abi" && row.language.toLowerCase() === "c++" ? "Native C++ output"
              : "Third-party" : label,
        row,
        ...(actual ?? edge),
        canonicalEdge,
        ...(native && { native }),
      };
    }
    return { role: direct && label !== "Binding" && label !== "Python registry" ? "native" : role,
      label, row, ...recorded(role, label, row, direct), canonicalEdge: false };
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
    const items = comparisonRows(scenario, nonReplayable, false, canonical);
    const anchored = items.some(item => item.row !== timingBaseline
      && timingRatio(scenario, item.row, timingBaseline, item.label) !== undefined);
    // An independent control that other rows were checked against is a comparator, not a pending row.
    const compared = new Set(items.flatMap(item => !item.canonicalEdge && item.comparator ? [item.comparator] : []));
    const rows = items
      .sort((left, right) => compareImplementationRoles(left.label, right.label))
      .map(({ role, label, row, comparator, outcome, difference, native }) => {
      const isReference = role === "reference";
      const control = !isReference && row.analyticalControl && compared.has(row);
      const witness = !isReference && row.name === scenario.diagnosticReferenceName && compared.has(row);
      const timing = parityTiming(scenario, row, timingBaseline, label, anchored);
      return `<tr data-implementation="${escapeHtml(row.name)}" class="role-${role}${outcome === "fail" ? " has-failure" : ""}">
        <th scope="row">${implementationIdentity(row.name, isReference && canonical ? canonical.measurement : row, isReference,
          label === "Binding" || label === "Python registry")}</th>
        <td><span class="n4-ledger-role">${label}</span></td>
        <td>${comparator ? implementationIdentity(comparator.name, comparator, comparator === scenario.reference) : "—"}</td>
        <td class="n4-ledger-num">${measured(difference)}</td>
        <td class="n4-ledger-num">${measured(row.score, number)}</td>
        ${timing}
        <td>${result(row, outcome, isReference && !row.canonicalImplementation
          ? basis?.gate === "diagnosticCheck" ? "diagnostic" : "reference"
          : canonical && row === timingBaseline ? "reference" : control ? "control" : witness ? "diagnostic" : undefined,
          Boolean(canonical), native)}</td>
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
          ${heading("Difference", "delta")}${heading("Score", "score")}${heading("Elapsed time", "time")}<th scope="col">Result</th></tr></thead>
        ${bodies}
      </table>
    </div>
  </div>`;
}

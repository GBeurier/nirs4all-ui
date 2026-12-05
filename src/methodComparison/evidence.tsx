/**
 * Evidence model for the scientific method catalog.
 *
 * Raw measurements, statuses, verdict strings and notes come verbatim from the
 * scientific owner (the Methods adapter) and are never rewritten here. This
 * module reads the optional structured evidence fields — `referenceCheck` /
 * `nativeCheck` on measurements and `seedPolicy` on
 * scenarios — validates them at runtime and counts them with explicit
 * denominators. A missing field means the fact was not observed: it is shown
 * as "not recorded" (NR) and never enters a denominator. Counts are per
 * recorded check; values from incompatible scenarios are never averaged.
 */
import type {
  ComparisonMeasurement,
  ComparisonMethod,
  ComparisonMetric,
  ComparisonScenario,
  ComparisonValue,
} from "./types.js";

export type CheckOutcome = NonNullable<ComparisonMeasurement["referenceCheck"]>;
export type CheckGate = "referenceCheck" | "nativeCheck" | "diagnosticCheck";
export type ComparatorRole = "reference" | "native" | "library" | "variant";

/** Undefined means the owner did not record this comparison. */
export function checkOutcome(
  measurement: ComparisonMeasurement | undefined,
  gate: CheckGate,
): CheckOutcome | undefined {
  return measurement?.[gate];
}

export interface EvidenceWarning {
  label: string;
  detail: string;
}

const varyingSeedWarning: EvidenceWarning = {
  label: "Random seed varies between runs",
  detail: "The test changes the algorithm seed. Compare results using the same seed.",
};

export interface ComparatorRow {
  role: ComparatorRole;
  measurement: ComparisonMeasurement;
}

export function implementationType(
  row: ComparisonMeasurement,
): "build" | "binding" {
  return (
    row.implementationType ??
    (row.language.toLowerCase() === "c++" ? "build" : "binding")
  );
}

export function isDefaultBinding(row: ComparisonMeasurement): boolean {
  return row.bindingRoute !== "rust_dynamic" && row.bindingRoute !== "wasm_c_abi"
    && row.bindingRoute !== "registry_pls4all";
}

export function comparatorRows(scenario: ComparisonScenario): ComparatorRow[] {
  const rows: ComparatorRow[] = [];
  if (scenario.reference)
    rows.push({ role: "reference", measurement: scenario.reference });
  if (scenario.native)
    rows.push({ role: "native", measurement: scenario.native });
  const builds = scenario.variants.filter(
    (row) => implementationType(row) === "build",
  );
  const bindings = scenario.variants.filter(
    (row) => implementationType(row) === "binding",
  );
  for (const measurement of builds) rows.push({ role: "variant", measurement });
  for (const measurement of scenario.libraries)
    rows.push({ role: "library", measurement });
  for (const measurement of bindings)
    rows.push({ role: "variant", measurement });
  return rows;
}

export const roleTitles: Record<ComparatorRole, string> = {
  reference: "Reference",
  native: "Native",
  library: "Library",
  variant: "Variant",
};

export interface CheckTally {
  pass: number;
  fail: number;
  informational: number;
  unavailable: number;
  /** pass + fail + informational + unavailable — checks actually recorded. */
  recorded: number;
  /** pass + fail — the denominator of every pass fraction shown. */
  evaluated: number;
  /** comparator rows (excluding the gate's own basis row) with no recorded outcome. */
  unobserved: number;
}

/** Format the results observed against the selected basis. */
export function tallyText(tally: CheckTally): string {
  if (tally.recorded === 0) {
    return tally.unobserved > 0
      ? `no checks recorded · ${tally.unobserved} comparator rows unchecked`
      : "no comparator rows in this evidence set";
  }
  const parts: string[] = [];
  if (tally.evaluated > 0) {
    parts.push(`${tally.pass} of ${tally.evaluated} evaluated checks pass`);
    if (tally.fail > 0) parts.push(`${tally.fail} fail`);
  } else {
    parts.push("no evaluated checks");
  }
  if (tally.informational > 0)
    parts.push(`${tally.informational} informational`);
  if (tally.unavailable > 0) parts.push(`${tally.unavailable} unavailable`);
  if (tally.unobserved > 0) parts.push(`${tally.unobserved} not recorded`);
  return parts.join(" · ");
}

export function emptyTally(): CheckTally {
  return {
    pass: 0,
    fail: 0,
    informational: 0,
    unavailable: 0,
    recorded: 0,
    evaluated: 0,
    unobserved: 0,
  };
}

export function addTally(sum: CheckTally, part: CheckTally): void {
  sum.pass += part.pass;
  sum.fail += part.fail;
  sum.informational += part.informational;
  sum.unavailable += part.unavailable;
  sum.recorded += part.recorded;
  sum.evaluated += part.evaluated;
  sum.unobserved += part.unobserved;
}

function tallyGate(
  scenario: ComparisonScenario,
  gate: CheckGate,
  basis: ComparisonMeasurement,
): CheckTally {
  const tally = emptyTally();
  for (const { measurement } of comparatorRows(scenario)) {
    if (measurement === basis) continue;
    const outcome = checkOutcome(measurement, gate);
    if (outcome) {
      tally[outcome] += 1;
      tally.recorded += 1;
      if (outcome === "pass" || outcome === "fail") tally.evaluated += 1;
    } else {
      tally.unobserved += 1;
    }
  }
  return tally;
}

function isNativeCppRun(row: ComparisonMeasurement | undefined): row is ComparisonMeasurement {
  return row?.executionRoute === "native_c_abi" && row.language.toLowerCase() === "c++"
    && row.implementationType !== "binding" && (!row.implementationType || row.name === "Portable libn4m");
}

export function primaryMeasurements(scenario: ComparisonScenario, sdk = false) {
  if (sdk) return scenario.native ? [scenario.native] : [];
  return [scenario.native, ...scenario.variants].filter(isNativeCppRun);
}

export function nativeCppRun(scenario: ComparisonScenario) {
  return [scenario.native, ...scenario.variants].find(isNativeCppRun);
}

/**
 * A run that only compares bindings with one another, each row stating its own `bindingConformance.basis`. It declares no
 * canonical operand, comparison protocol, reference, C++ run, library or reference verdict, so it lies outside the canonical
 * comparison and is not a canonical case that is missing. Any one of those fields makes it an ordinary scenario again.
 */
export function isBindingConformanceOnly(scenario: ComparisonScenario): boolean {
  const rows = [scenario.native, ...scenario.variants].filter(row => row !== undefined);
  return scenario.executed !== false && !scenario.canonicalReferenceOperand && !scenario.comparisonProtocol
    && !scenario.reference && scenario.libraries.length === 0 && !scenario.thirdPartyPairs?.length
    && !nativeCppRun(scenario) && !rows.some(row => row.referenceCheck || row.referenceDelta)
    && scenario.variants.length > 0
    && scenario.variants.every(row => implementationType(row) === "binding" && Boolean(row.bindingConformance?.basis));
}

/** Another output of the native C++ run, such as the fitted axis. It is not a compute variant. */
export function isNativeCppOutput(scenario: ComparisonScenario, row: ComparisonMeasurement) {
  const run = nativeCppRun(scenario);
  return run !== undefined && row !== run && isNativeCppRun(row)
    && row.symbol !== undefined && row.symbol === run.symbol && row.version === run.version;
}

/** Use a measured comparator for the binding in this execution mode. */
export function bindingComparison(
  scenario: ComparisonScenario, row: ComparisonMeasurement, useNativeOnly: boolean, sdk: boolean,
) {
  const native = sdk ? scenario.native : nativeCppRun(scenario);
  const reference = useNativeOnly || (sdk && scenario.reference?.standaloneControl) ? undefined : scenario.reference;
  const candidates = [
    { comparator: native === row ? undefined : native, outcome: row.nativeCheck, difference: row.nativeDelta },
    { comparator: reference, outcome: row.referenceCheck, difference: row.referenceDelta },
  ].filter(check => check.comparator && check.outcome && check.outcome !== "unavailable");
  return candidates.find(check => check.outcome === "pass") ?? candidates.find(check => check.outcome === "fail") ?? candidates[0];
}

export function comparisonBasis(scenario: ComparisonScenario) {
  if (scenario.reference)
    return {
      row: scenario.reference,
      gate: "referenceCheck",
      field: "referenceDelta",
    } as const;
  if (scenario.native)
    return {
      row: scenario.native,
      gate: "nativeCheck",
      field: "nativeDelta",
    } as const;
  const diagnostic = scenario.libraries.find(
    (row) => row.name === scenario.diagnosticReferenceName,
  );
  if (diagnostic)
    return {
      row: diagnostic,
      gate: "diagnosticCheck",
      field: "diagnosticDelta",
    } as const;
  return undefined;
}

export interface ReferenceIdentity {
  key: string;
  name: string;
  language: string;
  version: string | undefined;
}

/** Distinct reference identities (name + language + version) across scenarios. */
export function referenceIdentities(
  method: ComparisonMethod,
): ReferenceIdentity[] {
  if (method.canonicalReference) {
    if (method.canonicalReference.kind === "native") return [];
    const { name, implementationName, language, version } = method.canonicalReference.measurement;
    return [{ key: [name, language, version].join("\u0000"), name: implementationName ?? name, language, version }];
  }
  if (method.validation?.category === "original") return [];
  const identities = new Map<string, ReferenceIdentity>();
  for (const scenario of method.scenarios) {
    const reference = scenario.reference;
    if (!reference) continue;
    const key = [
      reference.name,
      reference.language,
      reference.version ?? "",
    ].join("\u0000");
    if (!identities.has(key)) {
      identities.set(key, {
        key,
        name: reference.name,
        language: reference.language,
        version: reference.version,
      });
    }
  }
  return [...identities.values()];
}

export function identityText(identity: ReferenceIdentity): string {
  return `${identity.name}${identity.version ? ` ${identity.version}` : ""} · ${identity.language}`;
}

export interface MethodEvidence {
  method: ComparisonMethod;
  references: ReferenceIdentity[];
  /** Check counts summed across the method's scenarios (counts, not averages). */
  activeTally: CheckTally;
  nativeBasisCount: number;
  scenarioCount: number;
  warnings: EvidenceWarning[];
  failedChecks: number;
  evaluatedChecks: number;
  passedChecks: number;
  informationalChecks: number;
  externalWarnings: number;
  recordedChecks: number;
  missingNative: number;
  missingReference: number;
  haystack: string;
}

export function methodEvidence(method: ComparisonMethod): MethodEvidence {
  const activeTally = emptyTally();
  let nativeBasisCount = 0;
  const warnings = method.scenarios.some(scenario => scenario.seedPolicy === "varies")
    ? [varyingSeedWarning]
    : [];
  let missingNative = 0;
  let missingReference = 0;
  let externalWarnings = 0;
  for (const scenario of method.scenarios) {
    const basis = comparisonBasis(scenario);
    if (basis) {
      addTally(activeTally, tallyGate(scenario, basis.gate, basis.row));
      if (basis.gate === "nativeCheck") nativeBasisCount += 1;
      if (basis.gate === "referenceCheck") {
        externalWarnings += scenario.libraries.filter(row => row.externalWarning && row.referenceCheck === "informational").length;
      }
    }
    if (!scenario.native) missingNative += 1;
    if (method.canonicalReference
      ? method.canonicalReference.kind === "external" && scenario.canonicalReferenceOperand !== "reference"
        && !isBindingConformanceOnly(scenario)
      : !scenario.reference) missingReference += 1;
  }
  return {
    method,
    references: referenceIdentities(method),
    activeTally,
    nativeBasisCount,
    scenarioCount: method.scenarios.filter(scenario => scenario.executed !== false).length,
    warnings,
    failedChecks: activeTally.fail,
    evaluatedChecks: activeTally.evaluated,
    passedChecks: activeTally.pass,
    informationalChecks: activeTally.informational,
    externalWarnings,
    recordedChecks: activeTally.recorded,
    missingNative,
    missingReference,
    haystack: `${method.name} ${method.id} ${method.family}`.toLowerCase(),
  };
}

/** Archive category accent rotation (same palette as the old explorer). */
export const categoryAccents: readonly string[] = [
  "#0d9488",
  "#0891b2",
  "#4f46e5",
  "#d97706",
  "#10b981",
  "#0f766e",
  "#06b6d4",
  "#4338ca",
];

export const metricTitles: Record<ComparisonMetric, string> = {
  delta: "Difference from reference",
  time: "Elapsed time",
  score: "Score",
};

const numberFormat = new Intl.NumberFormat("en-US", {
  maximumSignificantDigits: 5,
});

export function formatValue(measure: ComparisonValue | undefined): string {
  if (!measure) return "—";
  const { value, metric } = measure;
  return `${value !== 0 && Math.abs(value) < 0.001 ? value.toExponential(3) : numberFormat.format(value)} ${metric}`;
}

export function formatTime(milliseconds: number | undefined): string {
  if (milliseconds == null) return "—";
  if (milliseconds === 0) return "0 ms";
  if (milliseconds < 1) return `${milliseconds.toFixed(3)} ms`;
  if (milliseconds < 1000) return `${numberFormat.format(milliseconds)} ms`;
  return `${(milliseconds / 1000).toFixed(2)} s`;
}

export function countText(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

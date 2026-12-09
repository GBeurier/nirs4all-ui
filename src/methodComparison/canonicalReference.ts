import { nativeCppRun } from "./evidence.js";
import { comparatorLabel, pairedSpeed } from "./measurementDisplay.js";
import type { ComparisonCheck, ComparisonMeasurement, ComparisonMethod, ComparisonScenario, ComparisonValue } from "./types.js";

/** Resolve the measured operand, which can be absent even when its identity is known. */
export function canonicalBaseline(scenario: ComparisonScenario, sdk = false) {
  if (scenario.canonicalReferenceOperand === "native") return nativeCppRun(scenario);
  if (scenario.canonicalReferenceOperand === "reference" && !(sdk && scenario.reference?.standaloneControl))
    return scenario.reference;
}

/** The owner declared a comparison with the external reference for this run, but recorded no reference measurement. */
export function referenceMeasurementMissing(scenario: ComparisonScenario) {
  return scenario.canonicalReferenceOperand === "reference" && !scenario.reference;
}

export function canonicalComparison(scenario: ComparisonScenario, row: ComparisonMeasurement, sdk = false) {
  const comparator = canonicalBaseline(scenario, sdk);
  if (!comparator || comparator === row) return {};
  const external = scenario.canonicalReferenceOperand === "reference";
  // A native edge in the producer's report is relative to its primary operand.
  if (!external && scenario.native !== comparator) return {};
  return {
    comparator,
    difference: external ? row.referenceDelta : row.nativeDelta,
    outcome: external ? row.referenceCheck : row.nativeCheck,
  };
}

/** A compute build qualifies against the primary owner output of its own run. */
export function variantComparison(scenario: ComparisonScenario, row: ComparisonMeasurement) {
  const portable = scenario.native;
  if (!portable || portable === row) return {};
  const cpp = scenario.portableMatchesCpp && (nativeCppRun(scenario)
    ?? (scenario.reference?.executionRoute === "native_c_abi" ? scenario.reference : undefined));
  return { comparator: cpp || portable, outcome: row.nativeCheck, difference: row.nativeDelta };
}

/**
 * A binding's agreement with the C++ run it was measured against. It is a separate fact from the verdict
 * against the canonical reference and never replaces it.
 */
export interface NativeAgreement {
  comparator: ComparisonMeasurement;
  outcome?: ComparisonCheck | undefined;
  difference?: ComparisonValue | undefined;
}

/** Only an external canonical operand leaves the native check as an independent fact beside the reference verdict. */
export function nativeAgreement(scenario: ComparisonScenario, row: ComparisonMeasurement, sdk = false): NativeAgreement | undefined {
  if (scenario.canonicalReferenceOperand !== "reference") return undefined;
  const comparator = sdk ? scenario.native : nativeCppRun(scenario);
  if (!comparator || comparator === row || (!row.nativeCheck && !row.nativeDelta)) return undefined;
  return { comparator, outcome: row.nativeCheck, difference: row.nativeDelta };
}

/** Exact comparison rules are stated by the owner as a zero tolerance. A missing tolerance is never assumed to be exact. */
export function isExactAgreement(agreement: NativeAgreement) {
  return agreement.difference?.tolerance === 0;
}

/** Sentence for a tooltip or a disclosure. The exact recorded difference is kept in full. */
export function nativeAgreementText(agreement: NativeAgreement): string {
  const { comparator, outcome, difference } = agreement;
  const exact = isExactAgreement(agreement);
  const name = comparatorLabel(comparator);
  const verdict = outcome === "pass" ? exact ? `Bit-identical to ${name}` : `Within tolerance of ${name}`
    : outcome === "fail" ? exact ? `Not bit-identical to ${name}` : `Outside tolerance of ${name}`
    : outcome === "informational" ? `Limited comparison with ${name}`
    : outcome === "unavailable" ? `Comparison with ${name} unavailable`
    : `Compared with ${name}`;
  return [`${verdict}, measured separately from the reference verdict`,
    difference && `${difference.value} ${difference.metric}${difference.tolerance === undefined ? "" : ` at tolerance ${difference.tolerance}`}`]
    .filter(Boolean).join(" · ");
}

/** Recover a single recorded reference from payloads that predate the canonical identity field. */
export function legacyReference(method: ComparisonMethod): ComparisonMeasurement | undefined {
  if (method.canonicalReference || method.sdkRecipe || method.validation?.category === "original") return undefined;
  const identities = new Map<string, ComparisonMeasurement>();
  for (const scenario of [...method.scenarios, ...(method.pipelineScenarios ?? [])]) {
    const row = scenario.reference;
    if (!row || row.standaloneControl || row.analyticalControl || row.referenceOtherVersion) continue;
    const identity = JSON.stringify([row.language, row.implementationName ?? row.name, row.symbol, row.version]);
    identities.set(identity, row);
  }
  return identities.size === 1 ? identities.values().next().value : undefined;
}

/** Pair reference and C++ elapsed times from a single executed scenario. */
export function referenceTimingPair(
  scenario: ComparisonScenario,
  reference: ComparisonMeasurement | undefined,
  cpp = nativeCppRun(scenario),
) {
  const hardware = scenario.hardware;
  if (scenario.executed === false || !reference || !cpp
      || reference.referenceOtherVersion || cpp === reference || cpp.standaloneControl
      || reference.timingComparable === false || cpp.timingComparable === false) return undefined;
  const archived = reference.timingSource === "archive" || cpp.timingSource === "archive";
  if (archived) {
    if (reference.timingSource !== "archive" || cpp.timingSource !== "archive"
        || reference.timingComparable !== true || cpp.timingComparable !== true
        || reference.standaloneControl || reference.analyticalControl) return undefined;
    const multiplier = pairedSpeed(cpp, reference);
    if (!reference.timingScope || multiplier === undefined || !Number.isFinite(multiplier) || multiplier <= 0)
      return undefined;
    return { key: ["archive", scenario.id], multiplier, scope: reference.timingScope, priority: -1, archived };
  }
  if (hardware?.source !== "local") return undefined;
  const { milliseconds: referenceMs } = reference;
  const { milliseconds: cppMs } = cpp;
  if (referenceMs == null || cppMs == null || referenceMs <= 0 || cppMs <= 0) return undefined;
  const protocol = scenario.comparisonProtocol;
  const explicit = reference.statistic ? pairedSpeed(cpp, reference) : undefined;
  let scope = explicit === undefined ? undefined : reference.timingScope;
  let priority = explicit === undefined ? 0 : 2;
  if (!scope && scenario.canonicalReferenceOperand === "reference" && reference.canonicalImplementation
      && scenario.reference === reference && scenario.native === cpp && cpp.executionRoute === "native_c_abi") {
    // Older versions of the standalone receipt renderer published the two clocks but omitted their labels.
    if (!reference.timingScope && !cpp.timingScope && !reference.statistic && !cpp.statistic
        && (protocol === "Direct C++ and reference on matched pipeline inputs"
          || protocol === "Direct predictions on matched calibration and held-out rows")) {
      scope = "One direct run per implementation on the same archived inputs; setup can differ between routes";
    } else if (reference.statistic === "median" && cpp.statistic === "median"
        && reference.samples === cpp.samples && reference.samples && cpp.timingScope
        && ((protocol?.startsWith("live_spectral_v1/") && !reference.timingScope && reference.language === "Python")
          || (protocol === "beads_authors_octave_v1" && reference.language === "Octave"
            && reference.timingScope === "Endpoint adjustment, 30 BEADS iterations and baseline subtraction"))) {
      // These live receipts clock the reference callable inside the loaded interpreter.
      scope = "Median reference callable and direct C++ times on the same input";
      priority = 1;
    }
  }
  if (!scope) return undefined;
  const multiplier = explicit ?? referenceMs / cppMs;
  if (!Number.isFinite(multiplier) || multiplier <= 0) return undefined;
  const { cpu, os, logicalCpus, threadsPerCell, concurrentCells } = hardware;
  const key = [
    protocol ?? scenario.id, cpu, os, logicalCpus, threadsPerCell, concurrentCells,
    scope, reference.statistic, reference.implementationName ?? reference.name, reference.version,
    [cpp.implementationName ?? cpp.name, cpp.language, cpp.version, cpp.symbol,
      cpp.executionHost, cpp.standaloneControl, cpp.comparisonProfile],
  ];
  return { key, multiplier, scope, priority, archived };
}

/** The card describes the C++ implementation. Pipeline bindings have their own results. */
export function nativeReferenceScore(method: ComparisonMethod, sdk: boolean, recordedReference = legacyReference(method)) {
  if (method.canonicalReference?.kind !== "external" && !recordedReference) return undefined;
  const groups = new Map<string, { scenario: ComparisonScenario; delta: ComparisonValue; values: number[] }>();
  const timings = new Map<string, { scenario: ComparisonScenario; ratios: number[]; scope: string; priority: number; archived: boolean }>();
  // `missing` counts declared comparisons with no reference measurement. They are never skipped as if they had passed.
  const checks = { pass: 0, fail: 0, informational: 0, missing: 0 };
  for (const scenario of sdk ? method.pipelineScenarios ?? [] : method.scenarios) {
    if (referenceMeasurementMissing(scenario)) checks.missing++;
    const native = nativeCppRun(scenario);
    if (!native || native.standaloneControl) continue;
    const comparison = recordedReference && scenario.reference && !scenario.reference.standaloneControl
      && !scenario.reference.analyticalControl && !scenario.reference.referenceOtherVersion
      ? { ...scenario, canonicalReferenceOperand: "reference" as const } : scenario;
    const { comparator, difference, outcome } = canonicalComparison(comparison, native, sdk);
    if (outcome && outcome !== "unavailable") checks[outcome]++;
    const pair = referenceTimingPair(scenario, comparator, native);
    if (pair) {
      const key = JSON.stringify(pair.key);
      const group = timings.get(key) ?? { scenario, ratios: [], scope: pair.scope, priority: pair.priority, archived: pair.archived };
      group.ratios.push(pair.multiplier);
      timings.set(key, group);
    }
    if (!difference || !Number.isFinite(difference.value)) continue;
    const key = JSON.stringify([scenario.comparisonProtocol ?? scenario.id, difference.metric]);
    const group = groups.get(key) ?? { scenario, delta: difference, values: [] };
    group.values.push(difference.value);
    groups.set(key, group);
  }
  const group = [...groups.values()].sort((left, right) => right.values.length - left.values.length)[0];
  const count = group?.values.length ?? 0;
  const mean = group?.values.reduce((sum, value) => sum + value / count, 0);
  const spread = group && mean !== undefined && count > 1
    ? Math.sqrt(group.values.reduce((sum, value) => sum + (value - mean) ** 2 / (count - 1), 0)) : undefined;
  const timed = [...timings.values()].sort((left, right) => right.priority - left.priority
    || right.ratios.length - left.ratios.length)[0];
  const timing = timed && {
    multiplier: timed.ratios.reduce((sum, ratio) => sum + ratio / timed.ratios.length, 0),
    count: timed.ratios.length,
    scenario: timed.scenario,
    scope: timed.scope,
    archived: timed.archived,
  };
  return { checks, scenario: group?.scenario, metric: group?.delta.metric, mean, spread, count, timing };
}

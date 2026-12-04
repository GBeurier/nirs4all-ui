import { nativeCppRun } from "./evidence.js";
import { pairedSpeed } from "./measurementDisplay.js";
import type { ComparisonMeasurement, ComparisonMethod, ComparisonScenario, ComparisonValue } from "./types.js";

/** Resolve the measured operand, which can be absent even when its identity is known. */
export function canonicalBaseline(scenario: ComparisonScenario, sdk = false) {
  if (scenario.canonicalReferenceOperand === "native") return nativeCppRun(scenario);
  if (scenario.canonicalReferenceOperand === "reference" && !(sdk && scenario.reference?.standaloneControl))
    return scenario.reference;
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

/** The card describes the C++ implementation. Pipeline bindings have their own results. */
export function nativeReferenceScore(method: ComparisonMethod, sdk: boolean) {
  if (method.canonicalReference?.kind !== "external") return undefined;
  const groups = new Map<string, { scenario: ComparisonScenario; delta: ComparisonValue; values: number[]; changes: number[] }>();
  const checks = { pass: 0, fail: 0, informational: 0 };
  for (const scenario of sdk ? method.pipelineScenarios ?? [] : method.scenarios) {
    const native = nativeCppRun(scenario);
    if (!native || native.standaloneControl) continue;
    const { comparator, difference, outcome } = canonicalComparison(scenario, native, sdk);
    if (outcome && outcome !== "unavailable") checks[outcome]++;
    if (!difference || !Number.isFinite(difference.value)) continue;
    const key = JSON.stringify([scenario.comparisonProtocol ?? scenario.id, difference.metric]);
    const group = groups.get(key) ?? { scenario, delta: difference, values: [], changes: [] };
    group.values.push(difference.value);
    if (scenario.hardware?.source === "local") {
      const speed = pairedSpeed(native, comparator);
      // Aggregate only elapsed-time ratios from the same measured workload and machine.
      if (speed && JSON.stringify(scenario.hardware) === JSON.stringify(group.scenario.hardware)
          && native.timingScope === nativeCppRun(group.scenario)?.timingScope
          && native.statistic === nativeCppRun(group.scenario)?.statistic) group.changes.push((1 / speed - 1) * 100);
    }
    groups.set(key, group);
  }
  const group = [...groups.values()].sort((left, right) => right.values.length - left.values.length)[0];
  const count = group?.values.length ?? 0;
  const mean = group?.values.reduce((sum, value) => sum + value / count, 0);
  const spread = group && mean !== undefined && count > 1
    ? Math.sqrt(group.values.reduce((sum, value) => sum + (value - mean) ** 2 / (count - 1), 0)) : undefined;
  const timeChange = group?.changes.length
    ? group.changes.reduce((sum, change) => sum + change / group.changes.length, 0) : undefined;
  return { checks, scenario: group?.scenario, metric: group?.delta.metric, mean, spread, count, timeChange };
}

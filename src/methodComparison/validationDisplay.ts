import type { MethodEvidence } from "./evidence.js";
import type { ComparisonMethod, MethodCategory, ValidationStatus } from "./types.js";

export const methodCategoryLabels: Record<MethodCategory, string> = {
  original: "Original or theory-based method",
  reproducible_reference: "Reproducible reference",
  nonreplayable_reference: "Reference cannot be replayed exactly",
};

export function methodCategory(method: ComparisonMethod): MethodCategory | null {
  if (method.canonicalReference?.kind === "native") return "original";
  return method.validation?.category ?? null;
}

export const validationLabels: Record<ValidationStatus, string> = {
  validated: "Validated for the tested settings",
  partial: "Partially validated",
  failed: "Validation failed",
  pending: "Validation pending",
};

const failedCases = new Set([
  "divergence",
  "invalid_output",
  "native_error",
  "execution_error",
  "fail",
  "missing_native",
  "missing_native_output",
  "missing_or_failed",
  "oracle_error",
]);

export function hasComparisonFailure(evidence: MethodEvidence): boolean {
  return (
    evidence.failedChecks > 0 ||
    evidence.method.scenarios.some(
      (scenario) => scenario.status && failedCases.has(scenario.status),
    )
  );
}

export function validationStatus(evidence: MethodEvidence): ValidationStatus {
  return (
    evidence.method.validation?.status ??
    (hasComparisonFailure(evidence) ? "failed" : "pending")
  );
}

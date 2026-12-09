export type ComparisonCheck = "pass" | "fail" | "informational" | "unavailable";

/** All measurements, operands and verdicts are supplied by the scientific owner. */
export interface ComparisonMeasurement {
  name: string;
  implementationName?: string;
  language: string;
  symbol?: string;
  version?: string;
  status: string;
  /** Scientific reference measured by a standalone call, outside the pipeline runtime. */
  standaloneControl?: boolean;
  /** This library is the method's reference, but this run used a different baseline. */
  canonicalImplementation?: boolean;
  /** Same scientific implementation, measured with a different library version. */
  referenceOtherVersion?: boolean;
  /** Reconstructs an equation or invariant without an independent implementation of this method. */
  analyticalControl?: boolean;
  /** Pipeline host when it differs from the implementation language. */
  executionHost?: string;
  referenceCheck?: ComparisonCheck;
  /** Documented limit reproduced by this exact reference comparison. */
  reviewedReferenceLimit?: string;
  /** The owner measured an external discrepancy caused by a different scientific protocol. */
  externalWarning?: boolean;
  nativeCheck?: ComparisonCheck;
  diagnosticCheck?: "informational";
  referenceDelta?: ComparisonValue;
  nativeDelta?: ComparisonValue;
  diagnosticDelta?: ComparisonValue;
  score?: ComparisonValue;
  milliseconds?: number;
  /** Owner-defined timed workload and runtime boundaries within this scenario. */
  timingScope?: string;
  timingComparable?: boolean;
  timingSource?: "archive";
  /** The owner actually measured its primary implementation via this binding. */
  primaryBinding?: boolean;
  /** A direct C ABI probe attests native execution without qualifying a host binding. */
  executionRoute?: "native_c_abi";
  statistic?: string;
  samples?: number;
  note?: string;
  /** Named scientific profile of this implementation within the comparison. */
  comparisonProfile?: string;
  /** SDK run archive from the owner's validated evidence inventory. */
  archivePath?: string;
  implementationType?: "build" | "binding";
  bindingRoute?: string;
  bindingConformance?: { basis: string; outcome: ComparisonCheck };
}

export interface ComparisonValue {
  value: number;
  metric: string;
  tolerance?: number;
  acceptance?: "minimum" | "maximum";
}

/** A method's scientific comparator, shared by CLI and n4a executions. */
export interface CanonicalReference {
  kind: "external" | "native";
  measurement: ComparisonMeasurement;
}

/**
 * A method whose only execution is an SDK recipe: a composition of owner calls with no single native operation.
 * It has no canonical reference. Each scope is qualified on its own against a control, and the owner states which.
 */
export interface SdkRecipe {
  label: string;
  summary: string;
  steps: string[];
  /** Method and recipe pages, relative to the page that shows the card. */
  documentation: { label: string; href: string }[];
  scopes: { id: string; role: string; summary: string; control: "independent_reference" | "standalone_owner_conformance" }[];
  /** Routes that existing profiles declare. They credit no check. */
  profiles?: Record<string, { scopes: string[]; routes: string[] }>;
  profileNote?: string;
  /** Checks of the owner calls that make up the recipe. They credit no scope. */
  constituentChecks?: { count: number; credit: "none"; note: string };
}

export interface TimingHardware {
  source: "local" | "archive" | "ci" | "unknown";
  cpu?: string;
  os?: string;
  logicalCpus?: number;
  threadsPerCell?: number;
  concurrentCells?: number;
}

export interface CpuScaling {
  cpu: string;
  speedup: number;
  oneCpuMedianSeconds: number;
  fourCpuMedianSeconds: number;
  fourCpuWorkersReported: number;
}

export interface ComparisonScenario {
  id: string;
  status?: string;
  /** False for a requested check with no run record. */
  executed?: boolean;
  /** The owner verified the operands of this run, including any scenario-specific comparator. */
  recordedComparator?: boolean;
  scaling?: CpuScaling;
  hardware?: TimingHardware;
  label: string;
  /** Generator seed for the dataset, when recorded. */
  seed?: number;
  /** Seed of a stochastic algorithm; separate from the dataset generator. */
  algorithmSeed?: number;
  seedPolicy?: "fixed" | "varies";
  stochastic?: boolean;
  reference?: ComparisonMeasurement;
  native?: ComparisonMeasurement;
  /** The owner verified that the primary SDK and C++ runs produced identical recorded outputs. */
  portableMatchesCpp?: boolean;
  /** SDK scenario paired with this standalone run by the evidence producer. */
  pairedPipelineCase?: string;
  /** The operand of this run that matches the exact canonical implementation and version. */
  canonicalReferenceOperand?: "reference" | "native";
  basisNote?: string;
  /** Explanation for a reproduced, reviewed numerical limit. The comparison retains its raw verdict. */
  reviewedLimit?: string;
  /** Owner-defined protocol grouping comparable observations on different datasets. */
  comparisonProtocol?: string;
  diagnosticReferenceName?: string;
  /** Direct comparisons of third-party outputs from the same scenario. */
  thirdPartyPairs?: {
    left: string;
    right: string;
    difference: ComparisonValue;
  }[];
  libraries: ComparisonMeasurement[];
  variants: ComparisonMeasurement[];
}

export type MethodCategory =
  | "original"
  | "reproducible_reference"
  | "nonreplayable_reference";
export type ValidationStatus = "validated" | "partial" | "failed" | "pending";
export interface MethodValidation {
  category: MethodCategory | null;
  status: ValidationStatus;
  reason: string;
  variants: string[];
}

export interface ComparisonMethod {
  id: string;
  name: string;
  family: string;
  documentation?: string;
  canonicalReference?: CanonicalReference;
  referenceExplanation?: string;
  /** Present in place of `canonicalReference` for a method that runs as an SDK recipe. */
  sdkRecipe?: SdkRecipe;
  scenarios: ComparisonScenario[];
  /** SDK measurements supplied by the host, independent of direct runs. */
  pipelineScenarios?: ComparisonScenario[];
  pipelineReplay?: string;
  pipelineValidation?: Pick<MethodValidation, "status" | "reason">;
  /** Required binding comparisons verified by the host for each execution mode. */
  bindingValidation?: Record<"native" | "n4a", Record<string, {
    state: "pass" | "fail" | "partial" | "pending" | "caveat" | "na";
    detail: string;
  }>>;
  evidenceNote?: string;
  validation?: MethodValidation;
}

export type ComparisonMetric = "delta" | "time" | "score";
export interface ComparisonSelection {
  method: string;
  scenario: string;
  metric: ComparisonMetric;
}

export interface MethodComparisonProps {
  methods: ComparisonMethod[];
  selection: ComparisonSelection;
  initialQuery?: string;
  onSelect: (selection: ComparisonSelection) => void;
}

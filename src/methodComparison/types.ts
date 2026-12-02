/** All measurements, operands and verdicts are supplied by the scientific owner. */
export interface ComparisonMeasurement {
  name: string;
  language: string;
  version?: string;
  status: string;
  referenceDelta?: ComparisonValue;
  nativeDelta?: ComparisonValue;
  score?: ComparisonValue;
  milliseconds?: number;
  statistic?: string;
  samples?: number;
  note?: string;
}

export interface ComparisonValue {
  value: number;
  metric: string;
  tolerance?: number;
}

export interface ComparisonScenario {
  id: string;
  label: string;
  reference?: ComparisonMeasurement;
  native?: ComparisonMeasurement;
  libraries: ComparisonMeasurement[];
  variants: ComparisonMeasurement[];
}

export interface ComparisonMethod {
  id: string;
  name: string;
  family: string;
  documentation?: string;
  scenarios: ComparisonScenario[];
  evidenceNote?: string;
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
  onSelect: (selection: ComparisonSelection) => void;
}

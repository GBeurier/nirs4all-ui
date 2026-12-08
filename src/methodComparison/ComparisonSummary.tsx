import { useMemo, useState } from "react";
import { renderComparisonFrame } from "./comparisonSummaryTable.js";
import type { ComparisonMethod, ComparisonScenario } from "./types.js";

type ExecutionMode = "native" | "n4a";

export interface ComparisonSummaryProps {
  method: ComparisonMethod;
  executionMode?: ExecutionMode;
  initialScenario?: string;
}

function caseKey(scenario: ComparisonScenario) {
  return scenario.pairedPipelineCase ?? scenario.id;
}

export function ComparisonSummary({ method, executionMode, initialScenario }: ComparisonSummaryProps) {
  const { scenarios: cli, pipelineScenarios: sdk, canonicalReference: canonical } = method;
  const frames = useMemo(() => {
    const modes: ExecutionMode[] = executionMode ? [executionMode] : sdk?.length ? ["native", "n4a"] : ["native"];
    return modes.map(mode => ({ mode, scenarios: (mode === "n4a" ? sdk : cli) ?? [] }));
  }, [cli, sdk, executionMode]);
  const allScenarios = frames.flatMap(({ scenarios }) => scenarios);
  const [filter, setFilter] = useState(() => {
    const scenario = allScenarios.find(item => item.id === initialScenario);
    return scenario ? `case:${caseKey(scenario)}` : "";
  });
  const tests = [...new Set(allScenarios.flatMap(scenario => scenario.comparisonProtocol ? [scenario.comparisonProtocol] : []))];
  const cases = new Map<string, ComparisonScenario>();
  for (const scenario of allScenarios) {
    const key = caseKey(scenario);
    if (!cases.has(key)) cases.set(key, scenario);
  }
  const category = method.validation?.category;
  const html = useMemo(() => frames.map(({ mode, scenarios }) => {
    const selected = filter.startsWith("test:") ? scenarios.filter(scenario => scenario.comparisonProtocol === filter.slice(5))
      : filter.startsWith("case:") ? scenarios.filter(scenario => caseKey(scenario) === filter.slice(5)) : scenarios;
    return renderComparisonFrame(selected, category === "nonreplayable_reference" || category === "original", mode, canonical);
  }).join(""), [frames, filter, category, canonical]);
  return <section className="n4-comparison-overview" aria-label="Comparison results">
    {cases.size > 1 && <div className="n4-comparison-controls">
      <label>Scope <select aria-label="Scope" value={filter} onChange={event => setFilter(event.target.value)}>
        <option value="">All runs</option>
        {tests.length > 0 && <optgroup label="Tests">{tests.map(test => <option key={test} value={`test:${test}`}>{test}</option>)}</optgroup>}
        <optgroup label="Datasets and runs">{[...cases].map(([key, scenario]) =>
          <option key={key} data-scenario={scenario.id} value={`case:${key}`}>{scenario.label}</option>)}</optgroup>
      </select></label>
      <small title="Each value uses the largest comparable group for its metric. Select a test to inspect another group. Variance uses n − 1.">
        Mean and sample variance
      </small>
    </div>}
    <div className="n4-comparison-frames" dangerouslySetInnerHTML={{ __html: html }} />
  </section>;
}

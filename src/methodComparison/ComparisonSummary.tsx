import { useMemo, useState } from "react";
import { renderComparisonSummary } from "./comparisonSummaryTable.js";
import type { ComparisonMethod } from "./types.js";

export interface ComparisonSummaryProps {
  method: ComparisonMethod;
  executionMode?: "native" | "n4a";
}

export function ComparisonSummary({ method, executionMode = "native" }: ComparisonSummaryProps) {
  const [filter, setFilter] = useState("");
  const tests = [...new Set(method.scenarios.flatMap(scenario => scenario.comparisonProtocol ? [scenario.comparisonProtocol] : []))];
  const options = method.scenarios;
  const selected = useMemo(() => {
    if (filter.startsWith("test:")) return options.filter(scenario => scenario.comparisonProtocol === filter.slice(5));
    if (filter.startsWith("case:")) return options.slice(Number(filter.slice(5)), Number(filter.slice(5)) + 1);
    return options;
  }, [options, filter]);
  const html = useMemo(() => renderComparisonSummary(selected, method.validation?.category === "nonreplayable_reference", executionMode), [selected, method.validation?.category, executionMode]);
  return <section className="n4-comparison-overview" aria-label="Comparison results">
    {options.length > 1 && <div className="n4-comparison-controls">
      <label>Scope <select aria-label="Scope" value={filter} onChange={event => setFilter(event.target.value)}>
        <option value="">All runs</option>
        {tests.length > 0 && <optgroup label="Tests">{tests.map(test => <option key={test} value={`test:${test}`}>{test}</option>)}</optgroup>}
        <optgroup label="Datasets and runs">{options.map((scenario, index) => <option key={index} data-scenario={scenario.id} value={`case:${index}`}>{scenario.label}</option>)}</optgroup>
      </select></label>
      <small title="Each value uses the largest comparable group for its metric. Select a test to inspect another group. Variance uses n − 1.">
        Mean and sample variance
      </small>
    </div>}
    <div dangerouslySetInnerHTML={{ __html: html }} />
  </section>;
}

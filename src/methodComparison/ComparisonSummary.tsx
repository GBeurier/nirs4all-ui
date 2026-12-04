import { useId, useMemo, useState } from "react";
import { renderComparisonSummary } from "./comparisonSummaryTable.js";
import type { ComparisonMethod } from "./types.js";

export interface ComparisonSummaryProps {
  method: ComparisonMethod;
  executionMode?: "native" | "n4a";
  initialScenario?: string;
}

export function ComparisonSummary({ method, executionMode, initialScenario }: ComparisonSummaryProps) {
  const [pickedMode, setPickedMode] = useState<"native" | "n4a">("native");
  const modeName = useId();
  const mode = executionMode ?? pickedMode;
  const options = mode === "n4a" ? method.pipelineScenarios ?? [] : method.scenarios;
  const [filter, setFilter] = useState(() => {
    const index = options.findIndex(scenario => scenario.id === initialScenario);
    return index < 0 ? "" : `case:${index}`;
  });
  const tests = [...new Set(options.flatMap(scenario => scenario.comparisonProtocol ? [scenario.comparisonProtocol] : []))];
  const canChooseMode = executionMode === undefined && Boolean(method.pipelineScenarios?.length);
  const selected = useMemo(() => {
    if (filter.startsWith("test:")) return options.filter(scenario => scenario.comparisonProtocol === filter.slice(5));
    if (filter.startsWith("case:")) return options.slice(Number(filter.slice(5)), Number(filter.slice(5)) + 1);
    return options;
  }, [options, filter]);
  const category = method.validation?.category;
  const canonical = method.canonicalReference;
  const html = useMemo(() => renderComparisonSummary(
    selected, category === "nonreplayable_reference" || category === "original", mode, canonical),
    [selected, category, mode, canonical]);
  return <section className="n4-comparison-overview" aria-label="Comparison results">
    {(canChooseMode || options.length > 1) && <div className="n4-comparison-controls">
      {canChooseMode && <div className="n4-comparison-modes" role="group" aria-label="Execution mode">
        {(["native", "n4a"] as const).map(item => <label key={item}>
          <input type="radio" name={modeName} checked={mode === item} onChange={() => {
            setPickedMode(item);
            setFilter("");
          }} />
          <span>{item === "native" ? "CLI" : "n4a"}</span>
        </label>)}
      </div>}
      {options.length > 1 && <label>Scope <select aria-label="Scope" value={filter} onChange={event => setFilter(event.target.value)}>
        <option value="">All runs</option>
        {tests.length > 0 && <optgroup label="Tests">{tests.map(test => <option key={test} value={`test:${test}`}>{test}</option>)}</optgroup>}
        <optgroup label="Datasets and runs">{options.map((scenario, index) => <option key={index} data-scenario={scenario.id} value={`case:${index}`}>{scenario.label}</option>)}</optgroup>
      </select></label>}
      {options.length > 1 && <small title="Each value uses the largest comparable group for its metric. Select a test to inspect another group. Variance uses n − 1.">
        Mean and sample variance
      </small>}
    </div>}
    <div dangerouslySetInnerHTML={{ __html: html }} />
  </section>;
}

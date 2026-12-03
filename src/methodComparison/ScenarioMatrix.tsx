import { useEffect, useRef } from "react";
import type { ComparisonMetric, ComparisonScenario } from "./types.js";
import { metricTitles, type MethodEvidence } from "./evidence.js";
import { renderMethodTable } from "./documentationTable.js";

interface ScenarioMatrixProps {
  evidence: MethodEvidence;
  metric: ComparisonMetric;
  titleId: string;
  onMetric: (metric: ComparisonMetric) => void;
  onBack: () => void;
}

function Results({
  scenarios,
  quick = false,
  nonReplayable = false,
  metric = "delta",
}: {
  scenarios: ComparisonScenario[];
  quick?: boolean;
  nonReplayable?: boolean;
  metric?: ComparisonMetric;
}) {
  if (!scenarios.length)
    return (
      <p className="n4mc-none">
        No scenario was measured for this method in this evidence set.
      </p>
    );
  return (
    <div
      dangerouslySetInnerHTML={{
        __html: renderMethodTable(scenarios, quick ? "quick" : "detail", metric, nonReplayable),
      }}
    />
  );
}

export function ScenarioMatrix({
  evidence,
  metric,
  titleId,
  onMetric,
  onBack,
}: ScenarioMatrixProps) {
  const { method } = evidence;
  return (
    <div className="n4mc-detail method-detail">
      <button className="n4mc-back" type="button" onClick={onBack}>
        ← All methods
      </button>
      <div className="n4mc-reading-head">
        <div>
          <h2 className="n4mc-detail-title" tabIndex={-1} id={titleId}>
            {method.name}
          </h2>
          <small title={method.id}>
            {method.family} · {method.id}
          </small>
        </div>
        {method.documentation && (
          <a className="n4mc-read-doc" href={method.documentation}>
            Documentation ↗
          </a>
        )}
      </div>
      {method.evidenceNote && <p>{method.evidenceNote}</p>}
      <div className="n4mc-reading-controls">
        {method.scenarios.length > 0 && (
          <label>
            Metric{" "}
            <select
              aria-label="Highlighted metric"
              value={metric}
              onChange={(e) => onMetric(e.target.value as ComparisonMetric)}
            >
              {Object.entries(metricTitles).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <Results scenarios={method.scenarios} metric={metric} nonReplayable={method.validation?.category === "nonreplayable_reference"} />
    </div>
  );
}

export function QuickView({
  evidence,
  onClose,
  onFull,
}: {
  evidence: MethodEvidence;
  onClose: () => void;
  onFull: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { method } = evidence;
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => {
      if (element?.open) element.close();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="n4mc-quick"
      aria-label={`Quick view: ${method.name}`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          const rect = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < rect.left ||
            e.clientX > rect.right ||
            e.clientY < rect.top ||
            e.clientY > rect.bottom
          )
            onClose();
        }
      }}
    >
      <div className="n4mc-reading-head">
        <div>
          <small>{method.family} · Quick view</small>
          <h2>{method.name}</h2>
        </div>
        <nav className="n4mc-quick-links" aria-label="Method links">
          {method.documentation && (
            <a href={method.documentation}>Documentation ↗</a>
          )}
          <button type="button" onClick={onFull}>
            Full results →
          </button>
        </nav>
        <button
          aria-label="Close quick view"
          type="button"
          autoFocus
          onClick={onClose}
        >
          ×
        </button>
      </div>
      <Results scenarios={method.scenarios} quick nonReplayable={method.validation?.category === "nonreplayable_reference"} />
    </dialog>
  );
}

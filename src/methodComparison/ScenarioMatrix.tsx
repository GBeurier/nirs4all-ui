import type { ComparisonMethod, ComparisonMetric } from "./types.js";
import type { MethodEvidence } from "./evidence.js";
import { renderMethodTable } from "./documentationTable.js";
import { ComparisonSummary } from "./ComparisonSummary.js";
import { legacyReference, nativeReferenceScore } from "./canonicalReference.js";
import { ReferenceTimingBadge } from "./ReferenceTimingBadge.js";

interface ScenarioMatrixProps {
  evidence: MethodEvidence;
  metric: ComparisonMetric;
  titleId: string;
  onBack: () => void;
}

function Results({
  method,
  metric,
}: {
  method: ComparisonMethod;
  metric: ComparisonMetric;
}) {
  if (!method.scenarios.length)
    return (
      <p className="n4mc-none">
        No scenario was measured for this method in this evidence set.
      </p>
    );
  return (
    <div
      dangerouslySetInnerHTML={{
        __html: renderMethodTable(method.scenarios, "detail", metric,
          method.validation?.category === "nonreplayable_reference", method.canonicalReference),
      }}
    />
  );
}

export function ScenarioMatrix({
  evidence,
  metric,
  titleId,
  onBack,
}: ScenarioMatrixProps) {
  const { method } = evidence;
  const recordedReference = legacyReference(method);
  const reference = method.canonicalReference?.measurement ?? recordedReference;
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
          {reference && <ReferenceTimingBadge timing={nativeReferenceScore(method, false, recordedReference)?.timing}
            selfReference={method.canonicalReference?.kind === "native"} />}
        </div>
        {method.documentation && (
          <a className="n4mc-read-doc" href={method.documentation}>
            Documentation ↗
          </a>
        )}
      </div>
      {method.evidenceNote && <p>{method.evidenceNote}</p>}
      <ComparisonSummary key={method.id} method={method} />
      {method.scenarios.length > 0 && <details>
        <summary>Full CLI run details</summary>
        <Results method={method} metric={metric} />
      </details>}
      {!method.scenarios.length && !method.pipelineScenarios?.length && <Results method={method} metric={metric} />}
    </div>
  );
}

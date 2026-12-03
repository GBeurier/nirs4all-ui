/** Method documentation link, featured measurement and comparison summary. */
import type { CSSProperties } from "react";
import { comparisonBasis, countText, type MethodEvidence } from "./evidence.js";
import {
  compactNumber,
  languageIcons,
  shortName,
  signedMilliseconds,
  timingGap,
} from "./measurementDisplay.js";
import { ComparisonBarcode } from "./ComparisonBarcode.js";
import {
  hasComparisonFailure,
  methodCategoryLabels,
  validationLabels,
  validationStatus,
} from "./validationDisplay.js";

export interface MethodCardProps {
  evidence: MethodEvidence;
  accent: string;
  /** Show the family tag (used when cards are not grouped under a category head). */
  showFamily: boolean;
  onOpen: () => void;
  onPreview: (button: HTMLButtonElement) => void;
}

export function MethodCard({
  evidence,
  accent,
  showFamily,
  onOpen,
  onPreview,
}: MethodCardProps) {
  const { method } = evidence;
  const status = validationStatus(evidence);
  const featured = method.scenarios[0];
  const basis = featured && comparisonBasis(featured);
  const primary =
    featured?.native ?? featured?.variants.find((row) => row.primaryBinding);
  const comparator = basis?.row;
  const compare =
    comparator && primary && comparator !== primary ? primary : undefined;
  const gap =
    comparator && compare ? timingGap(compare, comparator) : undefined;
  const difference = basis && compare?.[basis.field];
  const language =
    comparator && languageIcons[comparator.language.toLowerCase()];
  const comparisonName = primary?.primaryBinding ? "Methods binding" : "Native";
  return (
    <article
      className="n4mc-card mcard"
      data-algo={method.id}
      data-validation={status}
      style={{ "--n4mc-accent": accent } as CSSProperties}
    >
      <header className="n4mc-card-head">
        <h3 className="n4mc-card-name">
          {method.documentation ? (
            <a
              className="n4mc-card-open method-link"
              href={method.documentation}
              aria-label={`Documentation for ${method.name}`}
            >
              {method.name}
              <span className="n4mc-doc-mark" aria-hidden="true">
                {" "}
                ↗
              </span>
            </a>
          ) : (
            <button
              type="button"
              className="n4mc-card-open method-link"
              onClick={onOpen}
              aria-label={`Open the exact comparison matrix for ${method.name}`}
            >
              {method.name}
            </button>
          )}
        </h3>
        {showFamily && (
          <span className="n4mc-card-family" title="Category">
            {method.family}
          </span>
        )}
      </header>
      <div className="n4mc-card-validation" title={method.validation?.reason}>
        <span className={`is-${status}`}>{validationLabels[status]}</span>
        {method.validation?.category && (
          <small>{methodCategoryLabels[method.validation.category]}</small>
        )}
      </div>
      <p className="n4mc-card-reference">
        <span>
          {basis?.gate === "nativeCheck" ? "Native reference" : "Reference"}
        </span>
        {comparator ? (
          <strong
            title={[comparator.name, comparator.language, comparator.version]
              .filter(Boolean)
              .join(" · ")}
          >
            {language && (
              <i
                className="n4mc-lang"
                data-lang={language}
                aria-hidden="true"
              />
            )}
            {shortName(comparator.name)}
          </strong>
        ) : (
          <span className="n4mc-missing">None recorded</span>
        )}
      </p>
      {primary && (
        <dl className="n4mc-card-measurements" title={featured?.label}>
          {compare && (
            <div>
              <dt>{comparisonName} difference</dt>
              <dd
                title={
                  difference
                    ? `${difference.value} ${difference.metric}`
                    : "Difference not measured"
                }
              >
                {difference ? (
                  <>
                    {compactNumber(difference.value)}{" "}
                    <small>{difference.metric}</small>
                  </>
                ) : (
                  "—"
                )}
              </dd>
            </div>
          )}
          <div>
            <dt>{gap !== undefined ? "Time gap" : `${comparisonName} time`}</dt>
            <dd
              title={
                gap !== undefined
                  ? `${primary.milliseconds} ms − ${comparator?.milliseconds} ms`
                  : "Recorded elapsed time"
              }
            >
              {gap !== undefined
                ? signedMilliseconds(gap)
                : primary.milliseconds != null
                  ? `${compactNumber(primary.milliseconds)} ms`
                  : "—"}
            </dd>
          </div>
        </dl>
      )}
      <ComparisonBarcode evidence={evidence} />
      {status !== "failed" && hasComparisonFailure(evidence) && (
        <small className="n4mc-fail-text">
          Some measured comparisons failed
        </small>
      )}
      {evidence.warnings.length > 0 && (
        <p
          className="n4mc-card-warn"
          title={evidence.warnings.map((warning) => warning.detail).join(" ")}
        >
          <span aria-hidden="true">⚠ </span>
          {evidence.warnings.map((warning) => warning.label).join(" · ")}
          {` — ${evidence.warnedScenarios}/${evidence.scenarioCount} scenarios`}
        </p>
      )}
      <footer className="n4mc-card-foot m-foot">
        <span>{countText(evidence.scenarioCount, "scenario")}</span>
        <button
          type="button"
          className="n4mc-card-matrix"
          onClick={(event) => onPreview(event.currentTarget)}
          aria-label={`Quick view for ${method.name}`}
          aria-haspopup="dialog"
          title="Quick comparison of differences and timings"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            aria-hidden="true"
          >
            <path d="M2 12s3.7-7 10-7 10 7 10 7-3.7 7-10 7S2 12 2 12Z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        </button>
      </footer>
    </article>
  );
}

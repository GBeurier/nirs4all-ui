/** Compact result card with direct documentation and a comparison preview. */
import type { CSSProperties } from "react";
import { countText, identityText, type MethodEvidence } from "./evidence.js";
import { OutcomeMeter } from "./OutcomeMeter.js";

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
  const { method, references } = evidence;
  const firstReference = references[0];
  const referenceTitle =
    references.length > 0
      ? `Distinct reference identities: ${references.map(identityText).join(", ")}`
      : "No reference measurement recorded in this evidence set";
  return (
    <article
      className="n4mc-card mcard"
      data-algo={method.id}
      style={{ "--n4mc-accent": accent } as CSSProperties}
    >
      <header className="n4mc-card-head">
        <h3 className="n4mc-card-name">
          <button
            type="button"
            className="n4mc-card-open method-link"
            onClick={onOpen}
            aria-label={`Open the exact comparison matrix for ${method.name}`}
          >
            {method.name}
          </button>
        </h3>
        {showFamily && (
          <span className="n4mc-card-family" title="Category">
            {method.family}
          </span>
        )}
      </header>
      <code className="n4mc-card-id m-sym">{method.id}</code>
      <p className="n4mc-card-ref" title={referenceTitle}>
        <span className="n4mc-role-tag n4mc-role-tag-reference">Ref</span>
        {firstReference ? (
          <>
            <span className="n4mc-ref-id">{identityText(firstReference)}</span>
            {references.length > 1 && (
              <span className="n4mc-ref-more">
                +{references.length - 1} more
              </span>
            )}
          </>
        ) : (
          <span className="n4mc-missing">none recorded</span>
        )}
      </p>
      <div className="n4mc-meters parity-pair">
        <OutcomeMeter
          label="vs reference"
          glyph="⇄"
          tally={evidence.referenceTally}
        />
        <OutcomeMeter
          label="vs native"
          glyph="⊻"
          tally={evidence.nativeTally}
        />
      </div>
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
        {evidence.failedChecks > 0 && (
          <span className="n4mc-fail-text">
            {countText(evidence.failedChecks, "failed check")}
          </span>
        )}
        {evidence.missingNative > 0 && (
          <span
            className="n4mc-missing"
            title="Scenarios where the expected native measurement is absent"
          >
            native missing ×{evidence.missingNative}
          </span>
        )}
        {method.documentation && (
          <a className="n4mc-doc m-doc" href={method.documentation}>
            docs ↗
          </a>
        )}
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
          </svg>{" "}
          Quick view
        </button>
      </footer>
    </article>
  );
}

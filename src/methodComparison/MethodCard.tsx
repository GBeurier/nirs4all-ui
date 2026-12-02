/**
 * Compact scientific result card. The documentation URL sits behind the title
 * and the stretched card surface (`.n4mc-card-open`); entries without a
 * documentation page fall back to opening the comparison matrix. Evidence is
 * one named active comparison basis plus one passed-vs-evaluated check count
 * with honest diagnostics (fails, info, n/a, not recorded, missing native).
 */
import type { CSSProperties } from "react";
import {
  countText,
  identityText,
  tallyText,
  type MethodEvidence,
} from "./evidence.js";

/** Languages with a local icon under assets/method-languages (methodCards.css). */
const languageIconSlugs: Record<string, string> = {
  python: "python",
  r: "r",
  "c++": "cplusplus",
  cpp: "cplusplus",
  matlab: "matlab",
  octave: "octave",
  javascript: "javascript",
  js: "javascript",
  rust: "rust",
  wasm: "wasm",
  webassembly: "wasm",
};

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
  const { method, references, nativeBasisCount } = evidence;
  const checks = evidence.activeTally;
  const firstReference = references[0];
  const languageSlug = firstReference
    ? languageIconSlugs[firstReference.language.trim().toLowerCase()]
    : undefined;
  const basisTitle = [
    references.length > 0
      ? `Distinct reference identities: ${references.map(identityText).join(", ")}`
      : "No external reference recorded in this evidence set",
    nativeBasisCount > 0
      ? `${countText(nativeBasisCount, "scenario")} use the native comparison basis`
      : "",
  ]
    .filter(Boolean)
    .join(". ");
  const diagnostics: string[] = [];
  if (checks.informational > 0)
    diagnostics.push(`${checks.informational} info`);
  if (checks.unavailable > 0)
    diagnostics.push(`${checks.unavailable} unavailable`);
  if (checks.unobserved > 0) diagnostics.push(`${checks.unobserved} unchecked`);
  if (evidence.missingNative > 0)
    diagnostics.push(`native missing ×${evidence.missingNative}`);
  const checksTitle =
    `Checks against the active basis of each scenario: ${tallyText(checks)}` +
    (evidence.missingNative > 0
      ? `. Expected native measurement absent in ${countText(evidence.missingNative, "scenario")}`
      : "");
  return (
    <article
      className="n4mc-card mcard"
      data-algo={method.id}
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
      <code className="n4mc-card-id m-sym">{method.id}</code>
      <p className="n4mc-card-basis" title={basisTitle}>
        <span
          className={`n4mc-role-tag n4mc-basis-tag${
            !firstReference && nativeBasisCount > 0
              ? " n4mc-basis-tag-native"
              : ""
          }`}
        >
          Basis
        </span>
        {firstReference ? (
          <>
            {languageSlug && (
              <i
                className="n4mc-lang"
                data-lang={languageSlug}
                aria-hidden="true"
              />
            )}
            <span className="n4mc-basis-name">
              {identityText(firstReference)}
            </span>
            {references.length > 1 && (
              <span className="n4mc-basis-more">
                +{references.length - 1} more
              </span>
            )}
            {nativeBasisCount > 0 && (
              <span className="n4mc-basis-native">
                native ×{nativeBasisCount}
              </span>
            )}
          </>
        ) : nativeBasisCount > 0 ? (
          <span className="n4mc-basis-name">
            native build
            {nativeBasisCount < evidence.scenarioCount
              ? ` · ${nativeBasisCount} of ${countText(evidence.scenarioCount, "scenario")}`
              : ""}
          </span>
        ) : (
          <span className="n4mc-missing">none recorded</span>
        )}
      </p>
      <p className="n4mc-card-checks" title={checksTitle}>
        {checks.evaluated > 0 ? (
          <>
            <span className="n4mc-checks-count">
              <span className="n4mc-checks-glyph" aria-hidden="true">
                {checks.fail > 0 ? "" : "✓ "}
              </span>
              <b>{checks.pass}</b> of <b>{checks.evaluated}</b>{" "}
              {checks.evaluated === 1 ? "check passes" : "checks pass"}
            </span>
            {checks.fail > 0 && (
              <span className="n4mc-fail-text">▲ {checks.fail} fail</span>
            )}
          </>
        ) : (
          <span className="n4mc-missing">no evaluated checks</span>
        )}
        {diagnostics.length > 0 && (
          <span className="n4mc-card-diag">{diagnostics.join(" · ")}</span>
        )}
      </p>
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
          </svg>{" "}
          Quick view
        </button>
      </footer>
    </article>
  );
}

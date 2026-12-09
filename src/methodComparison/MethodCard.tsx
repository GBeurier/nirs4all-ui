/** Compact method identity, reference measurement and execution-mode checks. */
import { useId, useMemo, type CSSProperties } from "react";
import { countText, type MethodEvidence } from "./evidence.js";
import { compactNumber, compactReference, languageIcons } from "./measurementDisplay.js";
import { legacyReference, nativeReferenceScore } from "./canonicalReference.js";
import { ParityGrid, parityChecks, ReferenceSymbol } from "./ParityGrid.js";
import { methodCategory, methodCategoryLabels, validationStatus } from "./validationDisplay.js";
import type { ComparisonMeasurement, ComparisonScenario } from "./types.js";

export interface MethodCardProps {
  evidence: MethodEvidence;
  accent: string;
  onOpen: () => void;
}

const noScenarios: ComparisonScenario[] = [];

function ModeIcon({ native }: { native: boolean }) {
  return native
    ? <span className="n4mc-mode-prompt" aria-hidden="true">
        <svg width="14" height="12" viewBox="0 0 14 12" fill="none">
          <path d="M2 3.25h1.75V5H2zm0 3.75h1.75v1.75H2z" fill="currentColor" />
          <path d="m6.5 2.75 4.5 3.25-4.5 3.25" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    : <span className="n4mc-mode-logo" aria-hidden="true" />;
}

function ComparisonModeFrame({ evidence, mode, recordedReference, score, onOpen }: {
  evidence: MethodEvidence;
  mode: "CLI" | "n4a";
  recordedReference: ComparisonMeasurement | undefined;
  score: ReturnType<typeof nativeReferenceScore>;
  onOpen: MethodCardProps["onOpen"];
}) {
  const id = useId();
  const { method } = evidence;
  const native = mode === "CLI";
  const scenarios = native ? method.scenarios : method.pipelineScenarios ?? noScenarios;
  const strip = useMemo(() => parityChecks({ ...method, scenarios }, !native), [method, scenarios, native]);
  const reference = method.canonicalReference?.measurement ?? recordedReference;
  const selfReference = method.canonicalReference?.kind === "native";
  const { mean, spread, count, metric, scenario, checks: referenceChecks } = score ?? {};
  const runValidation = native ? method.validation : method.pipelineValidation;
  const referenceMark = selfReference ? "original" : !reference ? "missing" : referenceChecks?.fail
    ? runValidation?.status === "partial" && referenceChecks.pass ? "partial" : "fail"
    : referenceChecks?.pass && !referenceChecks.missing ? "pass" : referenceChecks?.informational ? "nuance" : "pending";
  const noDelta = referenceMark === "pass" ? "Agreement recorded"
    : referenceMark === "partial" ? "Partially validated"
    : referenceMark === "fail" ? "Outside tolerance"
    : referenceMark === "nuance" ? "Limited comparison" : "Comparison pending";
  const badgeLabel = selfReference ? "n4m C++ is the reference"
    : !reference ? "Reference pending"
      : referenceChecks ? `n4m C++ vs reference · ${referenceChecks.pass} passed · ${referenceChecks.fail} failed · ${referenceChecks.informational} informational`
        + (referenceChecks.missing ? ` · ${referenceChecks.missing} not recorded` : "")
        : "C++ comparison pending";
  const checks = [...strip.thirdParty, ...strip.bindings, ...strip.variants];
  const canReplay = Boolean(method.pipelineReplay && scenarios.length > 0);
  const grid = checks.length ? <ParityGrid strip={strip} /> : <span className="n4mc-check-empty">
    {canReplay ? "Explore runs" : "No additional comparisons"}
  </span>;
  const go = <svg className="n4mc-check-go" width="8" height="12" viewBox="0 0 8 12" fill="none" aria-hidden="true">
    <path d="m2 2 4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
  const checkSummary = checks.length ? [
    `${checks.filter(check => check.status === "pass").length} passed`,
    `${checks.filter(check => check.status === "fail").length} failed`,
    `${checks.filter(check => check.status === "nuance").length} limited comparisons`,
    `${checks.filter(check => check.status === "pending").length} pending`,
  ].join(", ") : "No additional comparisons recorded.";

  return (
    <section className="n4mc-mode-panel" data-mode={mode} aria-labelledby={id}>
      <h4 id={id} className="n4mc-mode-label">
        <ModeIcon native={native} /> {mode}
      </h4>
      {reference && !selfReference && <div className="n4mc-cpp-result">
        <div className="n4mc-cpp-result-label" title={runValidation?.status === "partial" ? runValidation.reason : badgeLabel}>
          <span aria-hidden="true"><ReferenceSymbol mark={referenceMark} /></span>
          <span className="n4mc-sr">{badgeLabel}. </span>
          <span>n4m C++ vs reference</span>
        </div>
        <div className="n4mc-reference-values">
          {mean === undefined ? <small className="n4mc-cpp-pending">{noDelta}</small>
            : <span className={`n4mc-reference-delta is-${referenceMark}`}
              title={[`C++ vs reference · ${metric}: ${mean} · ${mode}`, scenario?.comparisonProtocol ?? scenario?.label,
                `n = ${count}`, spread === undefined ? "" : `Sample SD: ${spread}`].filter(Boolean).join(" · ")}>
              <span aria-hidden="true">Δ</span>
              <span><span className="n4mc-sr">Mean difference </span>{compactNumber(mean)}</span>
            </span>}
        </div>
      </div>}
      <div className="n4mc-card-results">
        <span className="n4mc-sr" id={`${id}-summary`}>{checkSummary}</span>
        {method.pipelineReplay ? (
          <a className="n4mc-check-action" href={method.pipelineReplay} aria-label={`View CLI and n4a results for ${method.name}`} aria-describedby={`${id}-summary`}>
            {grid}{go}
          </a>
        ) : (
          <button type="button" className="n4mc-card-matrix n4mc-check-action" onClick={onOpen}
            aria-label={`View comparison results for ${method.name}`} aria-describedby={`${id}-summary`}>
            {grid}{go}
          </button>
        )}
      </div>
    </section>
  );
}

export function MethodCard({ evidence, accent, onOpen }: MethodCardProps) {
  const { method } = evidence;
  const title = method.id.slice(method.id.indexOf(".") + 1);
  const validation = validationStatus(evidence);
  const canonical = method.canonicalReference;
  const recordedReference = legacyReference(method);
  const reference = canonical?.measurement ?? recordedReference;
  const selfReference = canonical?.kind === "native";
  const cliScore = nativeReferenceScore(method, false, recordedReference);
  const timing = cliScore?.timing;
  const timingHelp = selfReference ? "n4m C++ is this method’s timing baseline."
    : timing ? ["Reference elapsed time divided by direct n4m C++ elapsed time",
      timing.scope, timing.scenario.comparisonProtocol ?? timing.scenario.label,
      `n = ${timing.count}`, timing.scenario.hardware?.cpu].filter(Boolean).join(" · ")
      : "No matched timing is recorded for this reference and direct n4m C++.";
  const recipe = canonical ? undefined : method.sdkRecipe;
  const language = reference && languageIcons[reference.language.toLowerCase()];
  const ref = reference && (selfReference
    ? { library: "n4m", method: method.id.split(".").at(-1) }
    : compactReference(reference));
  const referenceDetails = reference && [...new Set([
    reference.language, reference.implementationName ?? reference.name, reference.symbol, reference.version,
  ].filter(Boolean))].join(" · ");
  const category = methodCategory(method);
  const methodType = category && methodCategoryLabels[category];
  const externalWarnings = evidence.externalWarnings + (method.pipelineScenarios ?? []).reduce((count, scenario) =>
    count + scenario.libraries.filter(row => row.externalWarning && row.referenceCheck === "informational").length, 0);
  const warnings = evidence.warnings;

  return (
    <article className="n4mc-card mcard" data-algo={method.id} data-validation={validation}
      style={{ "--n4mc-accent": accent } as CSSProperties}>
      <header className="n4mc-card-head">
        <div>
          <h3 className="n4mc-card-name">
            {method.documentation ? (
              <a className="n4mc-card-open method-link" href={method.documentation} aria-label={`Documentation for ${method.name}`} title={method.id}>
                {title}
              </a>
            ) : (
              <button type="button" className="n4mc-card-open method-link" onClick={onOpen} title={method.id}>{title}</button>
            )}
          </h3>
          <small className="n4mc-card-type" title={[method.name, methodType].filter(Boolean).join(" · ")}>{method.name}</small>
        </div>
      </header>
      <div className="n4mc-card-comparisons">
        <div className="n4mc-reference-frame" data-reference-kind={canonical?.kind ?? (recipe && "sdk-recipe")} role="group" aria-label="Scientific reference">
          <span className="n4mc-reference-caption">
            {(selfReference || recipe) && <span aria-hidden="true"><ReferenceSymbol mark="original" /></span>}
            Scientific reference
          </span>
          <strong className="n4mc-reference-name">
            {recipe ? <span className="n4mc-reference-identity" title={recipe.summary}>
              <b>{recipe.label}</b>
              <span className="n4mc-reference-language">checked per scope</span>
            </span> : ref && reference ? <span className="n4mc-reference-identity" title={referenceDetails}>
              <span className="n4mc-reference-library">
                {language ? <i className="n4mc-lang" data-lang={language} role="img" aria-label={reference.language} />
                  : <span className="n4mc-reference-language">{reference.language}</span>}
                <span>{ref.library}</span>
              </span>
              {ref.method && !selfReference && <b>{ref.method}</b>}
              {selfReference && <b>Native C++</b>}
            </span> : "Reference pending"}
          </strong>
          {reference && <span className="n4mc-reference-time" title={timingHelp}>
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true"><circle cx="8" cy="9" r="5" /><path d="M6 1.5h4M8 4V1.5m0 4.5v3l2 1m1.5-6 1 1" /></svg>
            <span>{selfReference ? "1× · C++ baseline" : timing
              ? <><span className="n4mc-sr">Reference elapsed time </span>{compactNumber(timing.multiplier)}× C++ time</>
              : "No matched timing"}</span>
          </span>}
          {recipe && <details className="n4mc-reference-help">
            <summary aria-label="How this recipe was tested" title="How this recipe was tested">
              <span aria-hidden="true">?</span>
            </summary>
            <div>
              <strong>{recipe.label}</strong>
              <p>{recipe.summary}</p>
              <ol>{recipe.steps.map(step => <li key={step}>{step}</li>)}</ol>
              <p>Each scope is checked against its own control:</p>
              <ul>{recipe.scopes.map(scope => <li key={scope.id} title={scope.summary}>
                <code>{scope.id}</code>{" · "}
                {scope.control === "independent_reference" ? "independent reference" : "standalone Methods estimator (conformance control)"}
              </li>)}</ul>
              {recipe.constituentChecks && <p>{recipe.constituentChecks.note}</p>}
              {recipe.profileNote && <p>{recipe.profileNote}</p>}
              <p>{recipe.documentation.map((link, index) => <span key={link.href}>
                {index > 0 && " · "}<a href={link.href}>{link.label}</a>
              </span>)}</p>
            </div>
          </details>}
          {reference && <details className="n4mc-reference-help">
            <summary aria-label="How this reference was tested" title="How this reference was tested">
              <span aria-hidden="true">?</span>
            </summary>
            <div>
              <strong>{referenceDetails}</strong>
              {selfReference ? <p>n4m C++ is the reference for this method.</p>
                : canonical ? <p>CLI and n4a use this scientific reference for the C++ and third-party comparisons. Compute builds are checked against portable n4m.</p>
                  : <p>This implementation and version identify the reference recorded in the comparison data.</p>}
              {reference.note && <p>{reference.note}</p>}
              {method.referenceExplanation && <p>{method.referenceExplanation}</p>}
            </div>
          </details>}
        </div>
        <div className="n4mc-mode-layout">
          <ComparisonModeFrame evidence={evidence} mode="CLI" recordedReference={recordedReference} score={cliScore} onOpen={onOpen} />
          {Boolean(method.pipelineScenarios?.length) && <ComparisonModeFrame
            evidence={evidence} mode="n4a" recordedReference={recordedReference}
            score={nativeReferenceScore(method, true, recordedReference)} onOpen={onOpen}
          />}
        </div>
      </div>
      {(warnings.length > 0 || externalWarnings > 0) && (
        <p className="n4mc-card-warn" title={[
          ...warnings.map(warning => warning.detail),
          externalWarnings > 0 && "An external implementation uses a different scientific protocol. See the comparison table for the measured difference.",
        ].filter(Boolean).join(" ")}>
          <span aria-hidden="true">⚠ </span>{[
            ...warnings.map(warning => warning.label),
            externalWarnings > 0 && countText(externalWarnings, "external warning"),
          ].filter(Boolean).join(" · ")}
        </p>
      )}
    </article>
  );
}

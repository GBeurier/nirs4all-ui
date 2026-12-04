/** Compact method identity, reference measurement and execution-mode checks. */
import { useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { countText, type MethodEvidence } from "./evidence.js";
import { compactNumber, compactReference, languageIcons } from "./measurementDisplay.js";
import { nativeReferenceScore } from "./canonicalReference.js";
import { ParityGrid, parityChecks, ReferenceSymbol } from "./ParityGrid.js";
import { methodCategory, methodCategoryLabels, validationStatus } from "./validationDisplay.js";

export interface MethodCardProps {
  evidence: MethodEvidence;
  accent: string;
  onOpen: () => void;
  onPreview: (button: HTMLButtonElement) => void;
}

const modes = ["Native", "nirs4all"] as const;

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

export function MethodCard({ evidence, accent, onOpen, onPreview }: MethodCardProps) {
  const { method } = evidence;
  const title = method.id.slice(method.id.indexOf(".") + 1);
  const [mode, setMode] = useState<(typeof modes)[number]>("Native");
  const id = useId();
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const native = mode === "Native";
  const scenarios = native ? method.scenarios : method.pipelineScenarios ?? [];
  const strip = parityChecks({ ...method, scenarios }, !native);
  const validation = validationStatus(evidence);
  const canonical = method.canonicalReference;
  const reference = canonical?.measurement;
  const selfReference = canonical?.kind === "native";
  const language = reference && languageIcons[reference.language.toLowerCase()];
  const ref = reference && (selfReference
    ? { library: "n4m", method: method.id.split(".").at(-1) }
    : compactReference(reference));
  const referenceDetails = reference && [...new Set([
    reference.language, reference.implementationName ?? reference.name, reference.symbol, reference.version,
  ].filter(Boolean))].join(" · ");
  const score = nativeReferenceScore(method, !native);
  const { mean, spread, count, metric, scenario, checks: referenceChecks, timeChange } = score ?? {};
  const referenceMark = selfReference ? "original" : !reference ? "missing" : referenceChecks?.fail
    ? method.validation?.status === "partial" && referenceChecks.pass ? "partial" : "fail"
    : referenceChecks?.pass ? "pass" : referenceChecks?.informational ? "nuance" : "pending";
  const timeLabel = timeChange === undefined ? undefined : `${timeChange > 0 ? "+" : ""}${compactNumber(timeChange)}%`;
  const category = methodCategory(method);
  const methodType = category && methodCategoryLabels[category];
  const runValidation = native ? method.validation : method.pipelineValidation;
  const execution = native ? "CLI" : "n4a";
  const badgeLabel = selfReference ? "n4m C++ is the reference"
    : !reference ? "Reference pending"
      : referenceChecks ? `n4m C++ vs reference · ${referenceChecks.pass} passed · ${referenceChecks.fail} failed · ${referenceChecks.informational} informational`
        : "C++ comparison pending";
  const sdkCaveats = native ? 0 : scenarios.filter(item => item.canonicalReferenceOperand === "reference"
    && !item.reference?.standaloneControl && item.native?.referenceCheck === "informational").length;
  const checks = [...strip.thirdParty, ...strip.bindings, ...strip.variants];
  const canReplay = Boolean(method.pipelineReplay && scenarios.length > 0);
  const grid = checks.length ? <ParityGrid strip={strip} /> : <span className="n4mc-check-empty">
    {canReplay ? "View paired runs" : "No runs recorded"}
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

  function selectTab(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const directions = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"];
    if (!directions.includes(event.key)) return;
    event.preventDefault();
    const next = event.key === "Home" ? 0 : event.key === "End" ? 1 : 1 - index;
    setMode(modes[next]!);
    tabs.current[next]?.focus();
  }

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
      <div className="n4mc-reference-frame" data-reference-kind={canonical?.kind} role="group" aria-label="Scientific reference">
        <span className="n4mc-card-status" title={badgeLabel}>
          <span aria-hidden="true"><ReferenceSymbol mark={referenceMark} /></span>
          <span className="n4mc-sr">{badgeLabel}</span>
        </span>
        <strong className="n4mc-reference-name" id={`${id}-reference`}>
          {ref && reference ? <span className="n4mc-reference-identity" title={referenceDetails}>
            <span className="n4mc-reference-library">
              {language ? <i className="n4mc-lang" data-lang={language} role="img" aria-label={reference.language} />
                : <span className="n4mc-reference-language">{reference.language}</span>}
              <span>{ref.library}</span>
            </span>
            {ref.method && <b>{ref.method}</b>}
          </span> : "Reference pending"}
        </strong>
        {canonical?.kind === "external" && <span className="n4mc-reference-values" aria-live="polite">
          <span className={`n4mc-reference-delta is-${referenceMark}`}
            title={mean === undefined ? `C++ vs reference (${execution}): difference not measured` : `C++ vs reference · ${metric}: ${mean} · ${execution}`}>
            <span aria-hidden="true">Δ</span>
            <span><span className="n4mc-sr">C++ vs reference difference </span>{mean === undefined ? "—" : compactNumber(mean)}</span>
          </span>
          <span className="n4mc-reference-time" title={timeLabel
            ? `${execution} elapsed time change for n4m C++ vs the reference. Positive means slower.`
            : `No matched elapsed time recorded for ${execution}`}>
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true"><circle cx="8" cy="9" r="5" /><path d="M6 1.5h4M8 4V1.5m0 4.5v3l2 1m1.5-6 1 1" /></svg>
            <span><span className="n4mc-sr">Elapsed time change </span>{timeLabel ?? "—"}</span>
          </span>
        </span>}
        {reference && <details className="n4mc-reference-help">
          <summary aria-label="How this reference was tested" title="How this reference was tested">
            <span aria-hidden="true">?</span>
          </summary>
          <div>
            <strong>{referenceDetails}</strong>
            {selfReference ? <p>n4m C++ is the reference for this method.</p>
              : <p>The difference and elapsed time compare n4m C++ with this reference in the selected execution mode.</p>}
            {!selfReference && mean === undefined && <p>No matched n4m C++ comparison is recorded for {execution}.</p>}
            {scenario && <p>{scenario.comparisonProtocol ?? scenario.label} · {metric} · n = {count}</p>}
            {runValidation?.status === "partial" && <p><strong>Partially validated.</strong> {runValidation.reason}</p>}
            {spread !== undefined && <p>Mean difference {compactNumber(mean!)} ± {compactNumber(spread)} sample standard deviation.</p>}
            {reference.note && <p>{reference.note}</p>}
            {scenario?.hardware?.source === "local" && scenario.hardware.cpu && <p>
              {scenario.hardware.cpu}{scenario.hardware.threadsPerCell ? ` · ${countText(scenario.hardware.threadsPerCell, "thread")}` : ""}
            </p>}
          </div>
        </details>}
      </div>
      <div className="n4mc-mode-layout">
        <div className="n4mc-mode-tabs" role="tablist" aria-label={`${method.name} execution mode`} aria-orientation="vertical">
          {modes.map((item, index) => (
            <button key={item} type="button" role="tab" ref={element => { tabs.current[index] = element; }}
              id={`${id}-${item}`} data-mode={item} aria-controls={`${id}-checks`} aria-describedby={reference ? `${id}-reference` : undefined} aria-selected={mode === item} aria-label={item === "Native" ? "CLI" : "n4a"} title={item === "Native" ? "Direct language calls (CLI)" : "nirs4all pipelines"}
              tabIndex={mode === item ? 0 : -1} onClick={() => setMode(item)} onKeyDown={event => selectTab(event, index)}>
              <ModeIcon native={item === "Native"} />
              <span className="n4mc-mode-label" aria-hidden="true">{item === "Native" ? "CLI" : "n4a"}</span>
            </button>
          ))}
        </div>
        <div className="n4mc-mode-panel" role="tabpanel" id={`${id}-checks`} aria-labelledby={`${id}-${mode}`}>
          <div className="n4mc-card-results">
            <span className="n4mc-sr" id={`${id}-summary`}>{checkSummary}</span>
            {native ? (
              <button type="button" className="n4mc-card-matrix n4mc-check-action" onClick={event => onPreview(event.currentTarget)}
                aria-label={`Quick view for ${method.name}`} aria-describedby={`${id}-summary`} aria-haspopup="dialog">
                {grid}{go}
              </button>
            ) : method.pipelineReplay && scenarios.length > 0 ? (
              <a className="n4mc-check-action" href={method.pipelineReplay} aria-label={`Replay nirs4all comparisons for ${method.name}`} aria-describedby={`${id}-summary`}>
                {grid}{go}
              </a>
            ) : (
              <div className="n4mc-check-action">
                {grid}
              </div>
            )}
          </div>
        </div>
      </div>
      {native && (evidence.warnings.length > 0 || evidence.externalWarnings > 0) && (
        <p className="n4mc-card-warn" title={[
          ...evidence.warnings.map(warning => warning.detail),
          evidence.externalWarnings > 0 && "An external implementation uses a different scientific protocol. See the comparison table for the measured difference.",
        ].filter(Boolean).join(" ")}>
          <span aria-hidden="true">⚠ </span>{[
            ...evidence.warnings.map(warning => warning.label),
            evidence.externalWarnings > 0 && countText(evidence.externalWarnings, "external warning"),
          ].filter(Boolean).join(" · ")}
        </p>
      )}
      {sdkCaveats > 0 && <p className="n4mc-card-warn" title="These SDK comparisons explored a different scientific protocol.">
        <span aria-hidden="true">⚠ </span>{countText(sdkCaveats, "limited comparison")}
      </p>}
    </article>
  );
}

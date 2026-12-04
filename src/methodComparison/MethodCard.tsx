/** Compact method identity, reference measurement and execution-mode checks. */
import { useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { countText, nativeCppRun, primaryMeasurements, type MethodEvidence } from "./evidence.js";
import { compactNumber, compactReference, languageIcons, pairedSpeed } from "./measurementDisplay.js";
import { comparisonRows } from "./documentationTable.js";
import { ParityGrid, parityChecks, ReferenceSymbol } from "./ParityGrid.js";
import type { ComparisonMeasurement, ComparisonScenario, MethodCategory } from "./types.js";
import { methodCategoryLabels, validationLabels, validationStatus } from "./validationDisplay.js";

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

function qualifiedSpeed(scenario: ComparisonScenario, row: ComparisonMeasurement) {
  return !row.primaryBinding && scenario.hardware?.source === "local"
    ? pairedSpeed(row, scenario.reference) : undefined;
}

function referenceProfile(scenarios: ComparisonScenario[], sdk: boolean) {
  const primary = scenarios.flatMap(scenario => scenario.reference
    ? primaryMeasurements(scenario, sdk).map(row => ({ scenario, row, reference: scenario.reference! })) : []);
  const pipelineMeasurements = sdk ? primary.filter(({ reference }) => !reference.standaloneControl) : [];
  const scoped = pipelineMeasurements.length > 0 ? pipelineMeasurements : primary;
  const directMeasurements = scoped.filter(({ row }) => row.referenceDelta);
  const bindingMeasurements = !sdk && !directMeasurements.length ? scenarios.flatMap(scenario => scenario.reference
    ? [scenario.native, ...scenario.variants]
      .filter((row): row is ComparisonMeasurement => Boolean(row?.primaryBinding && !row.executionRoute && row.referenceDelta))
      .map(row => ({ scenario, row, reference: scenario.reference! }))
    : []) : [];
  const observations = directMeasurements.length ? directMeasurements : bindingMeasurements.length ? bindingMeasurements : scoped;
  const featured = observations.find(({ row }) => row.referenceCheck === "fail")
    ?? observations.find(({ scenario, row }) => row.referenceDelta && qualifiedSpeed(scenario, row) !== undefined)
    ?? observations.find(({ row }) => row.referenceDelta)
    ?? observations[0];
  if (!featured) return {
    reference: scenarios.find(scenario => scenario.reference?.symbol)?.reference
      ?? scenarios.find(scenario => scenario.reference)?.reference,
  };
  const { row, scenario, reference } = featured;
  const comparable = scenario.comparisonProtocol ? observations.filter(other =>
    other.scenario.comparisonProtocol === scenario.comparisonProtocol
    && other.reference.name === reference.name && other.reference.language === reference.language
    && other.reference.version === reference.version && other.reference.symbol === reference.symbol
    && other.reference.executionHost === reference.executionHost
    && other.reference.standaloneControl === reference.standaloneControl
    && other.row.name === row.name
    && other.row.language === row.language && other.row.version === row.version
    && other.row.referenceDelta?.metric === row.referenceDelta?.metric
  ) : [featured];
  const deltas = comparable.flatMap(item => item.row.referenceDelta ? [item.row.referenceDelta.value] : []);
  const mean = deltas.length ? deltas.reduce((sum, value) => sum + value, 0) / deltas.length : undefined;
  const spread = mean !== undefined && deltas.length > 1
    ? Math.sqrt(deltas.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (deltas.length - 1))
    : undefined;
  return { reference, row, scenario, mean, spread, count: deltas.length, viaBinding: bindingMeasurements.length > 0 };
}

function firstMeasuredCheck(scenarios: ComparisonScenario[], category?: MethodCategory | null) {
  for (const scenario of scenarios) {
    const check = comparisonRows(scenario, category === "nonreplayable_reference").find(row =>
      row.difference && row.comparator && (category !== "original" || row.comparator !== scenario.reference));
    if (check) return { ...check, scenario };
  }
}

function firstMeasuredScore(scenarios: ComparisonScenario[]) {
  for (const scenario of scenarios) {
    const row = [scenario.native, scenario.reference, ...scenario.variants, ...scenario.libraries].find(row => row?.score);
    if (row?.score) return { score: row.score, row, scenario };
  }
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
  const referenceMark = strip.reference.kind === "reference" ? strip.reference.status : strip.reference.kind;
  const isOriginal = method.validation?.category === "original";
  const { reference: externalReference, row, scenario, mean, spread, count, viaBinding } = referenceProfile(isOriginal ? [] : scenarios, !native);
  const baselineScenario = native && !externalReference ? scenarios.find(candidate => nativeCppRun(candidate)) : undefined;
  const nativeBaseline = baselineScenario && nativeCppRun(baselineScenario);
  const reference = externalReference ?? nativeBaseline;
  const language = reference && languageIcons[reference.language.toLowerCase()];
  const ref = reference && (nativeBaseline
    ? { library: "n4m", method: method.id.split(".").at(-1) }
    : compactReference(reference));
  const referenceDetails = reference && [...new Set([
    reference.language, reference.name, reference.symbol, reference.version,
    reference.executionHost && `${reference.executionHost} pipeline host`,
  ].filter(Boolean))].join(" · ");
  const speed = row && scenario ? qualifiedSpeed(scenario, row) : undefined;
  const timeChange = speed === undefined ? undefined : Math.round((1 / speed - 1) * 100);
  const timingRow = row ?? nativeBaseline;
  const timingHost = (scenario ?? baselineScenario)?.hardware;
  const timing = timingHost?.source === "local" && !timingRow?.primaryBinding && timingRow?.milliseconds != null
    ? { milliseconds: timingRow.milliseconds, machine: timingHost.cpu, scope: timingRow.timingScope }
    : undefined;
  const timeLabel = timeChange === undefined
    ? timing && `${compactNumber(timing.milliseconds)} ms`
    : `${timeChange > 0 ? "+" : ""}${timeChange}%`;
  const timeTitle = timeChange === undefined
    ? timing && [`${timing.milliseconds} ms`, timing.machine, timing.scope].filter(Boolean).join(" · ")
    : "Change in elapsed time relative to the reference. Positive means slower.";
  const measuredCheck = mean === undefined ? firstMeasuredCheck(scenarios, method.validation?.category) : undefined;
  const difference = mean ?? measuredCheck?.difference?.value;
  const differenceMetric = row?.referenceDelta?.metric ?? measuredCheck?.difference?.metric;
  const differenceBasis = measuredCheck?.comparator?.name ?? externalReference?.name;
  const differenceSource = viaBinding ? `via ${row?.language}` : measuredCheck ? measuredCheck.label : undefined;
  const score = row?.score && scenario ? { score: row.score, row, scenario } : firstMeasuredScore(scenarios);
  const scoreLabel = score && (/rmse/i.test(score.score.metric) ? "RMSE" : "Score");
  const methodType = method.validation?.category && methodCategoryLabels[method.validation.category];
  const runValidation = native ? method.validation : method.pipelineValidation;
  const badgeLabel = [strip.reference.summary, runValidation && validationLabels[runValidation.status], runValidation?.reason]
    .filter(Boolean).join(" · ");
  const sdkCaveats = native ? 0 : scenarios.filter(item => item.native?.referenceCheck === "informational").length;
  const checks = [...strip.thirdParty, ...strip.bindings, ...strip.variants];
  const canReplay = Boolean(method.pipelineReplay && scenarios.length > 0);
  const grid = checks.length ? <ParityGrid strip={strip} /> : <span className="n4mc-check-empty">
    {canReplay ? "View paired runs" : "No runs recorded"}
    {canReplay && <span aria-hidden="true">↗</span>}
  </span>;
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
      <div className="n4mc-mode-layout">
        <div className="n4mc-mode-tabs" role="tablist" aria-label={`${method.name} execution mode`} aria-orientation="vertical">
          {modes.map((item, index) => (
            <button key={item} type="button" role="tab" ref={element => { tabs.current[index] = element; }}
              id={`${id}-${item}`} data-mode={item} aria-controls={`${id}-checks`} aria-selected={mode === item} aria-label={item} title={item}
              tabIndex={mode === item ? 0 : -1} onClick={() => setMode(item)} onKeyDown={event => selectTab(event, index)}>
              <ModeIcon native={item === "Native"} />
              <span className="n4mc-mode-label" aria-hidden="true">{item === "Native" ? "C++" : "n4a"}</span>
            </button>
          ))}
        </div>
        <div className="n4mc-mode-panel" role="tabpanel" id={`${id}-checks`} aria-labelledby={`${id}-${mode}`}>
          <div className="n4mc-reference-row">
            <div className="n4mc-reference-frame" role="group" aria-label="Reference">
              <span className="n4mc-card-status" title={badgeLabel}>
                <span aria-hidden="true"><ReferenceSymbol mark={referenceMark} /></span>
                <span className="n4mc-sr">{badgeLabel}</span>
              </span>
              <strong className="n4mc-reference-name">
                {ref && reference ? <>
                  {language ? <i className="n4mc-lang" data-lang={language} role="img" aria-label={reference.language} />
                    : <span className="n4mc-reference-language">{reference.language}</span>}
                  <span className="n4mc-reference-identity" title={referenceDetails}><span>{ref.library}</span>{ref.method && <b>{ref.method}</b>}</span>
                </> : native ? isOriginal ? "Original method" : "Reference pending" : scenarios.length ? "Reference pending" : "n4a run pending"}
              </strong>
              {(reference || difference !== undefined || score) && <details className="n4mc-reference-help">
                <summary aria-label="How this reference was tested" title="How this reference was tested">
                  <span aria-hidden="true">?</span>
                </summary>
                <div>
                  <strong>{referenceDetails}</strong>
                  {scenario && <p>{scenario.label}</p>}
                  {runValidation?.status === "partial" && <p><strong>Partially validated.</strong> {runValidation.reason}</p>}
                  {difference !== undefined && differenceSource && <p>{differenceMetric}: {difference} · {differenceSource} · vs {differenceBasis}</p>}
                  {spread !== undefined && <p>Mean difference {compactNumber(mean!)} ± {compactNumber(spread)} sample standard deviation over {count} cases.</p>}
                  {score && <p>{score.score.metric}: {score.score.value} · {score.row.name} · {score.scenario.label}</p>}
                  {[...new Set([scenario?.basisNote, measuredCheck?.scenario.basisNote, row?.note, reference?.note].filter(Boolean))].map(note => <p key={note}>{note}</p>)}
                  {scenario?.hardware?.source === "local" && scenario.hardware.cpu && <p>
                    {scenario.hardware.cpu}{scenario.hardware.threadsPerCell ? ` · ${countText(scenario.hardware.threadsPerCell, "thread")}` : ""}
                  </p>}
                </div>
              </details>}
            </div>
            <div className="n4mc-reference-values">
              <span className={`n4mc-reference-delta is-${differenceSource ? "pending" : referenceMark}`}
                title={difference === undefined ? "Difference not measured" : `${differenceMetric}: ${difference}${spread === undefined ? "" : ` ± ${spread} (n = ${count})`}${differenceBasis ? ` · vs ${differenceBasis}` : ""}${differenceSource ? ` · ${differenceSource}` : ""}`}>
                <span aria-label="Difference">Δ</span><span>{difference === undefined ? "—" : compactNumber(difference)}</span>
              </span>
              {timeLabel && <span className="n4mc-reference-time" title={timeTitle}>
                <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" aria-label="Elapsed time" role="img"><circle cx="8" cy="9" r="5" /><path d="M6 1.5h4M8 4V1.5m0 4.5v3l2 1m1.5-6 1 1" /></svg>
                {timeLabel}
              </span>}
              <span className="n4mc-reference-observation">
                {differenceSource && <small title={differenceSource}>{viaBinding ? row?.language : measuredCheck?.label}</small>}
                {score && <span className="n4mc-reference-score" title={`${score.score.metric}: ${score.score.value} · ${score.row.name}`}>{scoreLabel} {compactNumber(score.score.value)}</span>}
              </span>
            </div>
          </div>
          <div className="n4mc-card-results">
            <span className="n4mc-sr" id={`${id}-summary`}>{checkSummary}</span>
            {native ? (
              <button type="button" className="n4mc-card-matrix n4mc-check-action" onClick={event => onPreview(event.currentTarget)}
                aria-label={`Quick view for ${method.name}`} aria-describedby={`${id}-summary`} aria-haspopup="dialog">
                {grid}
              </button>
            ) : method.pipelineReplay && scenarios.length > 0 ? (
              <a className="n4mc-check-action" href={method.pipelineReplay} aria-label={`Replay nirs4all comparisons for ${method.name}`} aria-describedby={`${id}-summary`}>
                {grid}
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

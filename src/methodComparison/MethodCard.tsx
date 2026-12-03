/** Compact method identity, reference measurement and execution-mode checks. */
import { useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { countText, primaryMeasurements, type MethodEvidence } from "./evidence.js";
import { compactNumber, languageIcons, pairedSpeed, referenceName } from "./measurementDisplay.js";
import { ComparisonBarcode, parityStrip, ReferenceSymbol } from "./ComparisonBarcode.js";
import type { ComparisonScenario } from "./types.js";
import { methodCategoryLabels, validationLabels, validationStatus } from "./validationDisplay.js";

export interface MethodCardProps {
  evidence: MethodEvidence;
  accent: string;
  showFamily: boolean;
  onOpen: () => void;
  onPreview: (button: HTMLButtonElement) => void;
}

const modes = ["Native", "nirs4all"] as const;

function qualifiedSpeed(scenario: ComparisonScenario, row: NonNullable<ComparisonScenario["native"]>) {
  return !row.primaryBinding && row.executionRoute !== "native_c_abi" && scenario.hardware?.source === "local"
    ? pairedSpeed(row, scenario.reference) : undefined;
}

function referenceProfile(scenarios: ComparisonScenario[]) {
  const observations = scenarios.flatMap(scenario => scenario.reference
    ? primaryMeasurements(scenario).map(row => ({ scenario, row, reference: scenario.reference! })) : []);
  const featured = observations.find(({ row }) => row.referenceCheck === "fail")
    ?? observations.find(({ scenario, row }) => row.referenceDelta && qualifiedSpeed(scenario, row) !== undefined)
    ?? observations.find(({ row }) => row.referenceDelta)
    ?? observations[0];
  if (!featured) return { reference: scenarios.find(scenario => scenario.reference)?.reference };
  const { row, scenario, reference } = featured;
  const comparable = scenario.comparisonProtocol ? observations.filter(other =>
    other.scenario.comparisonProtocol === scenario.comparisonProtocol
    && other.reference.name === reference.name && other.reference.language === reference.language
    && other.reference.version === reference.version && other.reference.symbol === reference.symbol
    && other.row.name === row.name
    && other.row.language === row.language && other.row.version === row.version
    && other.row.referenceDelta?.metric === row.referenceDelta?.metric
  ) : [featured];
  const deltas = comparable.flatMap(item => item.row.referenceDelta ? [item.row.referenceDelta.value] : []);
  const mean = deltas.length ? deltas.reduce((sum, value) => sum + value, 0) / deltas.length : undefined;
  const spread = mean !== undefined && deltas.length > 1
    ? Math.sqrt(deltas.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (deltas.length - 1))
    : undefined;
  return { reference, row, scenario, mean, spread, count: deltas.length };
}

export function MethodCard({ evidence, accent, showFamily, onOpen, onPreview }: MethodCardProps) {
  const { method } = evidence;
  const [mode, setMode] = useState<(typeof modes)[number]>("Native");
  const id = useId();
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const native = mode === "Native";
  const scenarios = native ? method.scenarios : method.pipelineScenarios ?? [];
  const strip = parityStrip({ ...method, scenarios });
  const validation = validationStatus(evidence);
  const referenceMark = strip.reference.kind === "reference" ? strip.reference.status : strip.reference.kind;
  const { reference, row, scenario, mean, spread, count } = referenceProfile(scenarios);
  const language = reference && languageIcons[reference.language.toLowerCase()];
  const referenceDetails = reference && [reference.name, reference.symbol, reference.language, reference.version].filter(Boolean).join(" · ");
  const speed = row && scenario ? qualifiedSpeed(scenario, row) : undefined;
  const timeChange = speed === undefined ? undefined : Math.round((1 / speed - 1) * 100);
  const deltaLabel = mean === undefined ? "—" : compactNumber(mean);
  const methodType = method.validation?.category && methodCategoryLabels[method.validation.category];
  const nativeState = validation === "validated" ? "pass" : validation === "failed" ? "fail" : "pending";
  const badgeLabel = native ? validationLabels[validation] : scenarios.length ? strip.reference.summary : "No SDK results yet";
  const proofLabel = native || scenarios.length ? countText(scenarios.length, "scenario") : "No SDK results yet";
  const checks = [...strip.thirdParty, ...strip.bindings, ...strip.variants];
  const checkSummary = checks.length ? [
    `${checks.filter(check => check.status === "pass").length} passed`,
    `${checks.filter(check => check.status === "fail").length} failed`,
    `${checks.filter(check => check.status === "nuance").length} with caveats`,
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
              <a className="n4mc-card-open method-link" href={method.documentation} aria-label={`Documentation for ${method.name}`}>
                {method.name}<span className="n4mc-doc-mark" aria-hidden="true"> ↗</span>
              </a>
            ) : (
              <button type="button" className="n4mc-card-open method-link" onClick={onOpen}>{method.name}</button>
            )}
          </h3>
          {(showFamily || methodType) && <small className="n4mc-card-type">{showFamily ? method.family : methodType}</small>}
        </div>
        <span className="n4mc-card-status" title={native && method.validation?.reason || badgeLabel}>
          <ReferenceSymbol mark={native ? nativeState : referenceMark} />
          <span className="n4mc-sr">{badgeLabel}</span>
        </span>
      </header>
      <div className="n4mc-mode-tabs" role="tablist" aria-label={`${method.name} execution mode`} aria-orientation="vertical">
        {modes.map((item, index) => (
          <button key={item} type="button" role="tab" ref={element => { tabs.current[index] = element; }}
            id={`${id}-${item}`} aria-controls={`${id}-checks`} aria-selected={mode === item}
            tabIndex={mode === item ? 0 : -1} onClick={() => setMode(item)} onKeyDown={event => selectTab(event, index)}>
            {item}
          </button>
        ))}
      </div>
      <div className="n4mc-mode-panel" role="tabpanel" id={`${id}-checks`} aria-labelledby={`${id}-${mode}`}>
        <div className="n4mc-reference-frame">
          <div className="n4mc-reference-body">
            <span className="n4mc-reference-label">Reference</span>
            <strong className="n4mc-reference-name" title={referenceDetails}>
              {reference ? <>
                {language && <i className="n4mc-lang" data-lang={language} aria-hidden="true" />}
                <span>{referenceName(reference.symbol?.split("(")[0] ?? reference.name)}</span>
              </> : native && method.validation?.category === "original" ? "Original method" : "—"}
            </strong>
          </div>
          <div className="n4mc-reference-values">
            <span className={`n4mc-reference-delta is-${referenceMark}`}
              title={mean === undefined ? "Difference not measured" : `${row?.referenceDelta?.metric}: ${mean}${spread === undefined ? "" : ` ± ${spread} (n = ${count})`}`}>
              <span aria-label="Difference">Δ</span> {deltaLabel}
              {spread !== undefined && <small> ± {compactNumber(spread)}</small>}
            </span>
            <span className="n4mc-reference-time" title={timeChange === undefined ? "Comparable local timing unavailable" : "Change in elapsed time relative to the reference. Positive means slower."}>
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" aria-label="Elapsed time" role="img"><circle cx="8" cy="9" r="5" /><path d="M6 1.5h4M8 4V1.5m0 4.5v3l2 1m1.5-6 1 1" /></svg>
              {timeChange === undefined ? "—" : `${timeChange > 0 ? "+" : ""}${timeChange}%`}
            </span>
          </div>
          {reference && <details className="n4mc-reference-help">
            <summary aria-label="How this reference was tested" title="How this reference was tested">?</summary>
            <div>
              <strong>{referenceDetails}</strong>
              {scenario && <p>{scenario.label}</p>}
              <p>{scenario?.basisNote || row?.note || reference.note || strip.reference.summary}</p>
              {scenario?.hardware?.source === "local" && scenario.hardware.cpu && <p>
                {scenario.hardware.cpu}{scenario.hardware.threadsPerCell ? ` · ${countText(scenario.hardware.threadsPerCell, "thread")}` : ""}
              </p>}
            </div>
          </details>}
        </div>
        <div className="n4mc-card-results">
          <span className="n4mc-sr" id={`${id}-summary`}>{checkSummary}</span>
          {native ? (
            <button type="button" className="n4mc-card-matrix n4mc-check-action" onClick={event => onPreview(event.currentTarget)}
              aria-label={`Quick view for ${method.name}`} aria-describedby={`${id}-summary`} aria-haspopup="dialog">
              <ComparisonBarcode strip={strip} />
              <span className="n4mc-check-caption">{proofLabel}<span aria-hidden="true">Results ↗</span></span>
            </button>
          ) : method.pipelineReplay ? (
            <a className="n4mc-check-action" href={method.pipelineReplay} aria-label={`Replay nirs4all comparisons for ${method.name}`} aria-describedby={`${id}-summary`}>
              <ComparisonBarcode strip={strip} />
              <span className="n4mc-check-caption">{proofLabel}<span aria-hidden="true">Replay ↗</span></span>
            </a>
          ) : (
            <div className="n4mc-check-action">
              <ComparisonBarcode strip={strip} />
              <span className="n4mc-check-caption">{proofLabel}</span>
            </div>
          )}
        </div>
      </div>
      {native && evidence.warnings.length > 0 && (
        <p className="n4mc-card-warn" title={evidence.warnings.map(warning => warning.detail).join(" ")}>
          <span aria-hidden="true">⚠ </span>{evidence.warnings.map(warning => warning.label).join(" · ")}
        </p>
      )}
    </article>
  );
}

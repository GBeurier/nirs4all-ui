/** Compact method identity, reference measurement and execution-mode checks. */
import { useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { countText, nativeCppRun, primaryMeasurements, type MethodEvidence } from "./evidence.js";
import { compactNumber, languageIcons, pairedSpeed } from "./measurementDisplay.js";
import { ParityGrid, parityChecks, ReferenceSymbol } from "./ParityGrid.js";
import type { ComparisonScenario } from "./types.js";
import { methodCategoryLabels, validationLabels, validationStatus } from "./validationDisplay.js";

export interface MethodCardProps {
  evidence: MethodEvidence;
  accent: string;
  onOpen: () => void;
  onPreview: (button: HTMLButtonElement) => void;
}

const modes = ["Native", "nirs4all"] as const;

function referenceParts(name: string, symbol: string | undefined) {
  const identity = symbol?.split("(")[0]?.trim() ?? name;
  const namespaced = /^([\w.]+)::([\w.]+)/.exec(identity);
  if (namespaced) return { library: namespaced[1], method: namespaced[2] };
  const path = identity.split(".");
  if (path.length > 1 && path.every(part => /^\w+$/.test(part)))
    return { library: path[0], method: path.at(-1) };
  return { library: name, method: symbol && symbol !== name ? identity : undefined };
}

function ModeIcon({ native }: { native: boolean }) {
  return <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {native ? <><rect x="4" y="4" width="8" height="8" rx="1.5"/><path d="M6 2v2m4-2v2m-4 8v2m4-2v2M2 6h2m-2 4h2m8-4h2m-2 4h2"/></>
      : <><circle cx="3.5" cy="8" r="1.5"/><circle cx="12" cy="4" r="1.5"/><circle cx="12" cy="12" r="1.5"/><path d="M5 8h2m0 0 3.5-4M7 8l3.5 4"/></>}
  </svg>;
}

function qualifiedSpeed(scenario: ComparisonScenario, row: NonNullable<ComparisonScenario["native"]>) {
  return !row.primaryBinding && row.executionRoute !== "native_c_abi" && scenario.hardware?.source === "local"
    ? pairedSpeed(row, scenario.reference) : undefined;
}

function referenceProfile(scenarios: ComparisonScenario[], sdk: boolean) {
  const observations = scenarios.flatMap(scenario => scenario.reference
    ? primaryMeasurements(scenario, sdk).map(row => ({ scenario, row, reference: scenario.reference! })) : []);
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
  const { reference: externalReference, row, scenario, mean, spread, count } = referenceProfile(scenarios, !native);
  const nativeBaseline = native && !externalReference
    ? scenarios.map(nativeCppRun).find(value => value !== undefined) : undefined;
  const reference = externalReference ?? nativeBaseline;
  const language = reference && languageIcons[reference.language.toLowerCase()];
  const ref = reference && referenceParts(nativeBaseline ? "n4m" : reference.name, reference.symbol);
  const referenceDetails = reference && [reference.name, reference.symbol, reference.language, reference.version].filter(Boolean).join(" · ");
  const speed = row && scenario ? qualifiedSpeed(scenario, row) : undefined;
  const timeChange = speed === undefined ? nativeBaseline ? 0 : undefined : Math.round((1 / speed - 1) * 100);
  const deltaLabel = mean === undefined ? "—" : compactNumber(mean);
  const methodType = method.validation?.category && methodCategoryLabels[method.validation.category];
  const nativeState = validation === "validated" ? "pass" : validation === "failed" ? "fail" : "pending";
  const badgeLabel = native ? validationLabels[validation] : scenarios.length ? strip.reference.summary : "No SDK results yet";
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
                {title}
              </a>
            ) : (
              <button type="button" className="n4mc-card-open method-link" onClick={onOpen}>{title}</button>
            )}
          </h3>
          <small className="n4mc-card-type" title={methodType ?? undefined}>{method.name}</small>
        </div>
        <span className="n4mc-card-status" title={native && method.validation?.reason || badgeLabel}>
          <ReferenceSymbol mark={native ? nativeState : referenceMark} />
          <span className="n4mc-sr">{badgeLabel}</span>
        </span>
      </header>
      <div className="n4mc-mode-tabs" role="tablist" aria-label={`${method.name} execution mode`} aria-orientation="vertical">
        {modes.map((item, index) => (
          <button key={item} type="button" role="tab" ref={element => { tabs.current[index] = element; }}
            id={`${id}-${item}`} aria-controls={`${id}-checks`} aria-selected={mode === item} aria-label={item} title={item}
            tabIndex={mode === item ? 0 : -1} onClick={() => setMode(item)} onKeyDown={event => selectTab(event, index)}>
            <ModeIcon native={item === "Native"} />
          </button>
        ))}
      </div>
      <div className="n4mc-mode-panel" role="tabpanel" id={`${id}-checks`} aria-labelledby={`${id}-${mode}`}>
        <div className="n4mc-reference-row">
          <div className="n4mc-reference-frame" role="group" aria-label="Reference">
            <strong className="n4mc-reference-name">
              {ref ? <>
                {language && <i className="n4mc-lang" data-lang={language} aria-hidden="true" />}
                <span className="n4mc-reference-identity"><span>{ref.library}</span>{ref.method && <b>{ref.method}</b>}</span>
              </> : native ? "n4m · C++" : "—"}
            </strong>
            {reference && <details className="n4mc-reference-help">
              <summary aria-label="How this reference was tested" title="How this reference was tested">
                <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true"><rect x="3" y="2.5" width="10" height="11" rx="2"/><path d="M5.5 6h5m-5 3h4" /></svg>
              </summary>
              <div>
                <strong>{referenceDetails}</strong>
                {scenario && <p>{scenario.label}</p>}
                {spread !== undefined && <p>Mean difference {compactNumber(mean!)} ± {compactNumber(spread)} sample standard deviation over {count} cases.</p>}
                {[...new Set([scenario?.basisNote, row?.note, reference.note].filter(Boolean))].map(note => <p key={note}>{note}</p>)}
                {scenario?.hardware?.source === "local" && scenario.hardware.cpu && <p>
                  {scenario.hardware.cpu}{scenario.hardware.threadsPerCell ? ` · ${countText(scenario.hardware.threadsPerCell, "thread")}` : ""}
                </p>}
              </div>
            </details>}
          </div>
          <div className="n4mc-reference-values">
            <span className={`n4mc-reference-delta is-${referenceMark}`}
              title={mean === undefined ? "Difference not measured" : `${row?.referenceDelta?.metric}: ${mean}${spread === undefined ? "" : ` ± ${spread} (n = ${count})`}`}>
              <span aria-label="Difference">Δ</span><span>{deltaLabel}</span>
            </span>
            <span className="n4mc-reference-time" title={timeChange === undefined ? "Comparable local timing unavailable" : "Change in elapsed time relative to the reference. Positive means slower."}>
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" aria-label="Elapsed time" role="img"><circle cx="8" cy="9" r="5" /><path d="M6 1.5h4M8 4V1.5m0 4.5v3l2 1m1.5-6 1 1" /></svg>
              {timeChange === undefined ? "—" : `${timeChange > 0 ? "+" : ""}${timeChange}%`}
            </span>
          </div>
        </div>
        <div className="n4mc-card-results">
          <span className="n4mc-sr" id={`${id}-summary`}>{checkSummary}</span>
          {native ? (
            <button type="button" className="n4mc-card-matrix n4mc-check-action" onClick={event => onPreview(event.currentTarget)}
              aria-label={`Quick view for ${method.name}`} aria-describedby={`${id}-summary`} aria-haspopup="dialog">
              <ParityGrid strip={strip} />
            </button>
          ) : method.pipelineReplay ? (
            <a className="n4mc-check-action" href={method.pipelineReplay} aria-label={`Replay nirs4all comparisons for ${method.name}`} aria-describedby={`${id}-summary`}>
              <ParityGrid strip={strip} />
            </a>
          ) : (
            <div className="n4mc-check-action">
              <ParityGrid strip={strip} />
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

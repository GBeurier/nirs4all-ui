import { useEffect, useRef, useState } from "react";
import type { ComparisonMetric, ComparisonScenario } from "./types.js";
import {
  metricTitles,
  scenarioWarnings,
  type MethodEvidence,
} from "./evidence.js";
import { renderDocumentationTable } from "./documentationTable.js";

interface ScenarioMatrixProps {
  evidence: MethodEvidence;
  scenarioId: string;
  metric: ComparisonMetric;
  titleId: string;
  onScenario: (id: string) => void;
  onMetric: (metric: ComparisonMetric) => void;
  onBack: () => void;
}

function ScenarioPicker({
  scenarios,
  current,
  onChange,
}: {
  scenarios: ComparisonScenario[];
  current: string;
  onChange: (id: string) => void;
}) {
  const picker = useRef<HTMLSelectElement>(null);
  if (scenarios.length < 2) return null;
  const options = scenarios.map((scenario) => ({
    scenario,
    implementations: new Set(
      scenario.thirdPartyPairs?.flatMap(({ left, right }) => [left, right]),
    ).size,
  }));
  const richest = options.reduce((best, option) =>
    option.implementations > best.implementations ? option : best,
  );
  const selected = options.find((option) => option.scenario.id === current);
  return (
    <div className="n4mc-scenario-options">
      <label className="n4mc-scenario-select">
        Scenario ({scenarios.length})
        <select
          ref={picker}
          aria-label="Comparison scenario"
          value={current}
          onChange={(event) => onChange(event.target.value)}
        >
          {options.map(({ scenario, implementations }) => (
            <option value={scenario.id} key={scenario.id}>
              {scenario.label}
              {implementations
                ? ` · ${implementations} external implementations`
                : ""}
              {scenarioWarnings(scenario).length ? " ⚠" : ""}
            </option>
          ))}
        </select>
      </label>
      {richest.implementations > (selected?.implementations ?? 0) && (
        <button
          className="n4mc-scenario-jump"
          type="button"
          onClick={() => {
            picker.current?.focus();
            onChange(richest.scenario.id);
          }}
        >
          View scenario with {richest.implementations} external implementations
        </button>
      )}
    </div>
  );
}

function Results({
  scenario,
  quick = false,
  metric = "delta",
}: {
  scenario: ComparisonScenario | undefined;
  quick?: boolean;
  metric?: ComparisonMetric;
}) {
  if (!scenario)
    return (
      <p className="n4mc-none">
        No scenario was measured for this method in this evidence set.
      </p>
    );
  const warnings = scenarioWarnings(scenario);
  const notes = [
    scenario.seed != null && `Dataset seed ${scenario.seed}`,
    scenario.seedPolicy === "fixed" &&
      (scenario.algorithmSeed == null
        ? "Fixed algorithm seed"
        : `Algorithm seed ${scenario.algorithmSeed} (fixed)`),
    !scenario.native && "No primary native measurement recorded",
  ].filter(Boolean);
  return (
    <>
      <div
        dangerouslySetInnerHTML={{
          __html: renderDocumentationTable(
            scenario,
            quick ? "quick" : "detail",
            metric,
          ),
        }}
      />
      {(notes.length > 0 || warnings.length > 0) && (
        <p className="n4mc-science-notes">
          {notes.join(" · ")}{" "}
          {warnings.map((w) => (
            <span key={w.id} title={w.detail}>
              ⚠ {w.label}
            </span>
          ))}
        </p>
      )}
    </>
  );
}

export function ScenarioMatrix({
  evidence,
  scenarioId,
  metric,
  titleId,
  onScenario,
  onMetric,
  onBack,
}: ScenarioMatrixProps) {
  const { method } = evidence;
  const scenario =
    method.scenarios.find((s) => s.id === scenarioId) ?? method.scenarios[0];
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
        <ScenarioPicker
          scenarios={method.scenarios}
          current={scenario?.id ?? ""}
          onChange={onScenario}
        />
        {scenario && (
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
      <Results scenario={scenario} metric={metric} />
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
  onFull: (id: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { method } = evidence;
  const [id, setId] = useState(method.scenarios[0]?.id ?? "");
  const scenario = method.scenarios.find((s) => s.id === id);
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
          <button type="button" onClick={() => onFull(id)}>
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
      <ScenarioPicker
        scenarios={method.scenarios}
        current={id}
        onChange={setId}
      />
      <Results scenario={scenario} quick />
    </dialog>
  );
}

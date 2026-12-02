/**
 * Exact comparison matrix for one method: scenario picker, seed/stochastic
 * evidence strip, scenario-scoped check meters and a single compact table
 * holding every comparator row (reference, native, libraries, variants) with
 * archive role colors. Visualization 2 lives here: wall-time bars that compare
 * rows within the selected scenario only, with a visible legend and the exact
 * millisecond values as textual equivalent.
 */
import type { CSSProperties, ReactNode } from "react";
import type {
  ComparisonMeasurement,
  ComparisonMetric,
  ComparisonScenario,
} from "./types.js";
import {
  checkOutcome,
  countText,
  formatTime,
  formatValue,
  identityText,
  metricTitles,
  roleDescriptions,
  roleTitles,
  scenarioEvidence,
  scenarioWarnings,
  tallyGate,
  type ComparatorRole,
  type MethodEvidence,
  type ScenarioEvidence,
} from "./evidence.js";
import { CheckChip, OutcomeMeter } from "./OutcomeMeter.js";

export interface ScenarioMatrixProps {
  evidence: MethodEvidence;
  accent: string;
  scenarioId: string;
  metric: ComparisonMetric;
  titleId: string;
  onScenario: (scenarioId: string) => void;
  onMetric: (metric: ComparisonMetric) => void;
  onBack: () => void;
}

interface DisplayRow {
  role: ComparatorRole;
  measurement: ComparisonMeasurement | undefined;
}

function seedSummary(evidence: ScenarioEvidence): string {
  const labels = [];
  if (evidence.seed != null) labels.push(`Dataset seed ${evidence.seed}`);
  if (evidence.seedPolicy === "fixed") {
    labels.push(evidence.algorithmSeed == null ? "Fixed algorithm seed" : `Algorithm seed ${evidence.algorithmSeed} (fixed)`);
  }
  return labels.join(" · ");

}

function MatrixRow({
  row,
  metric,
  maxMilliseconds,
}: {
  row: DisplayRow;
  metric: ComparisonMetric;
  maxMilliseconds: number;
}) {
  const { role, measurement } = row;
  if (!measurement) {
    return (
      <tr className={`n4mc-row-${role} n4mc-row-missing`}>
        <th scope="row" className="n4mc-role">
          {roleTitles[role]}
        </th>
        <td className="n4mc-impl">
          <span className="n4mc-missing">No measurement recorded</span>
        </td>
        <td colSpan={6} className="n4mc-missing-note">
          expected comparator for this scenario; absent from the evidence set
        </td>
      </tr>
    );
  }
  const referenceOutcome = checkOutcome(measurement, "referenceCheck");
  const nativeOutcome = checkOutcome(measurement, "nativeCheck");
  const chips: ReactNode[] = [];
  if (referenceOutcome || role !== "reference")
    chips.push(<CheckChip key="ref" gate="ref" outcome={referenceOutcome} />);
  if (nativeOutcome || role !== "native")
    chips.push(<CheckChip key="nat" gate="native" outcome={nativeOutcome} />);
  const focus = (target: ComparisonMetric, base: string) =>
    metric === target ? `${base} n4mc-col-focus` : base;
  const timeMeta = [
    measurement.statistic,
    measurement.samples == null ? "" : `n = ${measurement.samples}`,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <tr
      className={`n4mc-row-${role}${role === "reference" ? " reference-row" : ""}`}
      data-implementation={measurement.name}
    >
      <th scope="row" className="n4mc-role" title={roleDescriptions[role]}>
        {roleTitles[role]}
      </th>
      <td className="n4mc-impl">
        <strong>{measurement.name}</strong>
        <small>
          {measurement.language}
          {measurement.version
            ? ` · ${measurement.version}`
            : " · version unrecorded"}
        </small>
      </td>
      <td className={focus("delta", "n4mc-num")}>
        {formatValue(measurement.referenceDelta)}
        {measurement.referenceDelta?.tolerance != null && (
          <small>threshold {measurement.referenceDelta.acceptance === "minimum" ? "≥" : "≤"} {measurement.referenceDelta.tolerance}</small>
        )}
      </td>
      <td className="n4mc-num">
        {formatValue(measurement.nativeDelta)}
        {measurement.nativeDelta?.tolerance != null && (
          <small>threshold {measurement.nativeDelta.acceptance === "minimum" ? "≥" : "≤"} {measurement.nativeDelta.tolerance}</small>
        )}
      </td>
      <td className={focus("score", "n4mc-num")}>
        {formatValue(measurement.score)}
      </td>
      <td className={focus("time", "n4mc-num n4mc-time-cell")}>
        <span className="n4mc-ms">{formatTime(measurement.milliseconds)}</span>
        {measurement.milliseconds != null && maxMilliseconds > 0 && (
          <span className="n4mc-tbar" aria-hidden="true">
            <i
              style={{
                width: `${(measurement.milliseconds / maxMilliseconds) * 100}%`,
              }}
            />
          </span>
        )}
        {timeMeta && <small>{timeMeta}</small>}
      </td>
      <td className="n4mc-checks">
        {chips.length > 0 ? chips : <span className="n4mc-dash">—</span>}
      </td>
      <td className="n4mc-status">
        {measurement.status}
        {measurement.note && <small>{measurement.note}</small>}
      </td>
    </tr>
  );
}

function ScenarioPanel({
  scenario,
  metric,
}: {
  scenario: ComparisonScenario;
  metric: ComparisonMetric;
}) {
  const seedEvidence = scenarioEvidence(scenario);
  const warnings = scenarioWarnings(seedEvidence);
  const seedLine = seedSummary(seedEvidence);
  const displayRows: DisplayRow[] = [
    { role: "reference", measurement: scenario.reference },
    { role: "native", measurement: scenario.native },
    ...scenario.libraries.map((measurement) => ({
      role: "library" as const,
      measurement,
    })),
    ...scenario.variants.map((measurement) => ({
      role: "variant" as const,
      measurement,
    })),
  ];
  const milliseconds = displayRows
    .map((row) => row.measurement?.milliseconds)
    .filter((value): value is number => value != null);
  const maxMilliseconds = milliseconds.length ? Math.max(...milliseconds) : 0;
  const comparatorCount = displayRows.filter((row) => row.measurement).length;
  const header = (target: ComparisonMetric | undefined, title: string) => (
    <th
      scope="col"
      className={target && metric === target ? "n4mc-col-focus" : undefined}
    >
      {title}
      {target && metric === target && (
        <span className="n4mc-sr"> (selected metric)</span>
      )}
    </th>
  );
  return (
    <>
      <div className="n4mc-evidence">
        {seedLine && <span className="n4mc-seed">{seedLine}</span>}
        {seedEvidence.stochastic === false && (
          <span className="n4mc-seed">recorded deterministic</span>
        )}
        {warnings.map((warning) => (
          <span key={warning.id} className="n4mc-warn" title={warning.detail}>
            <span aria-hidden="true">⚠ </span>
            {warning.label}
          </span>
        ))}
        <span className="n4mc-evidence-count">
          {countText(comparatorCount, "comparator row")}
        </span>
      </div>
      {warnings.length > 0 && (
        <p className="n4mc-warn-detail">
          {warnings.map((warning) => warning.detail).join(" ")}
        </p>
      )}
      <div className="n4mc-meters n4mc-meters-detail parity-pair">
        <OutcomeMeter
          label="checks vs reference (this scenario)"
          glyph="⇄"
          tally={tallyGate(scenario, "referenceCheck")}
        />
        <OutcomeMeter
          label="checks vs native (this scenario)"
          glyph="⊻"
          tally={tallyGate(scenario, "nativeCheck")}
        />
      </div>
      <div
        className="n4mc-matrix-wrap ptable-wrap"
        role="region"
        aria-label={`Exact comparison matrix · ${scenario.label}`}
        tabIndex={0}
      >
        <table className="n4mc-matrix ptable">
          <caption>
            Exact comparison matrix for scenario {scenario.label}: one row per
            comparator (reference, native, libraries, variants).
          </caption>
          <thead>
            <tr>
              {header(undefined, "Role")}
              {header(undefined, "Implementation")}
              {header("delta", metricTitles.delta)}
              {header(undefined, "Δ to native")}
              {header("score", metricTitles.score)}
              {header("time", metricTitles.time)}
              {header(undefined, "Checks")}
              {header(undefined, "Recorded outcome")}
            </tr>
          </thead>
          <tbody>
            {displayRows.map((row, index) => (
              <MatrixRow
                key={`${row.role}-${row.measurement?.name ?? "missing"}-${index}`}
                row={row}
                metric={metric}
                maxMilliseconds={maxMilliseconds}
              />
            ))}
          </tbody>
        </table>
      </div>
      <p className="n4mc-matrix-legend">
        <span className="n4mc-role-key n4mc-role-key-reference">
          Reference — {roleDescriptions.reference}
        </span>
        <span className="n4mc-role-key n4mc-role-key-native">
          Native — {roleDescriptions.native}
        </span>
        <span className="n4mc-role-key n4mc-role-key-library">
          Library — {roleDescriptions.library}
        </span>
        <span className="n4mc-role-key n4mc-role-key-variant">
          Variant — {roleDescriptions.variant}
        </span>
        <span>
          Wall-time bars compare rows within this scenario only (full bar =
          slowest row); the exact values are printed beside them.
        </span>
        <span>— means not recorded in this evidence set.</span>
      </p>
      {scenario.libraries.length === 0 && (
        <p className="n4mc-matrix-note">
          No external library comparator was recorded for this scenario.
        </p>
      )}
      {scenario.variants.length === 0 && (
        <p className="n4mc-matrix-note">
          No methods binding or build variant was recorded for this scenario.
        </p>
      )}
    </>
  );
}

export function ScenarioMatrix({
  evidence,
  accent,
  scenarioId,
  metric,
  titleId,
  onScenario,
  onMetric,
  onBack,
}: ScenarioMatrixProps) {
  const { method, references } = evidence;
  const scenario =
    method.scenarios.find((candidate) => candidate.id === scenarioId) ??
    method.scenarios[0];
  return (
    <div
      className="n4mc-detail method-detail"
      style={{ "--n4mc-accent": accent } as CSSProperties}
    >
      <div className="n4mc-detail-bar">
        <button
          type="button"
          className="n4mc-back method-back"
          data-dashboard="methodBack"
          onClick={onBack}
        >
          ← All methods <kbd>Esc</kbd>
        </button>
        <label className="n4mc-metric-pick">
          Metric
          <select
            aria-label="Highlighted metric"
            data-dashboard="metric"
            value={metric}
            onChange={(event) =>
              onMetric(event.target.value as ComparisonMetric)
            }
          >
            {Object.entries(metricTitles).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <header className="n4mc-detail-head method-head">
        <h2
          className="n4mc-detail-title"
          id={titleId}
          tabIndex={-1}
          data-dashboard="methodTitle"
        >
          {method.name}
        </h2>
        <p className="n4mc-detail-symbol method-symbol">
          <code>{method.id}</code>
          <span className="n4mc-family-chip">{method.family}</span>
          {method.documentation && (
            <a href={method.documentation}>Method documentation ↗</a>
          )}
        </p>
        <p className="n4mc-detail-refs">
          <span className="n4mc-role-tag n4mc-role-tag-reference">
            References
          </span>
          {references.length > 0 ? (
            <>
              {references.map(identityText).join(" · ")}
              <span className="n4mc-ref-count">
                {" — "}
                {references.length === 1
                  ? "1 distinct identity"
                  : `${references.length} distinct identities`}
              </span>
            </>
          ) : (
            <span className="n4mc-missing">
              none recorded in this evidence set
            </span>
          )}
        </p>
        <p className="n4mc-detail-scope">
          Across {countText(evidence.scenarioCount, "scenario")}: vs reference{" "}
          {evidence.referenceTally.pass}/{evidence.referenceTally.evaluated}{" "}
          evaluated checks pass · vs native {evidence.nativeTally.pass}/
          {evidence.nativeTally.evaluated} evaluated checks pass. Scenario
          values are never averaged together.
        </p>
        {method.evidenceNote && (
          <p className="n4mc-evidence-note">{method.evidenceNote}</p>
        )}
      </header>
      {method.scenarios.length > 6 && (
        <label className="n4mc-scenario-select">
          Scenario ({method.scenarios.length})
          <select aria-label="Comparison scenario" value={scenario?.id ?? ""} onChange={(event) => onScenario(event.target.value)}>
            {method.scenarios.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.label}{scenarioWarnings(candidate).length ? " ⚠" : ""}
              </option>
            ))}
          </select>
        </label>
      )}
      {method.scenarios.length > 0 && method.scenarios.length <= 6 && (
        <div
          className="n4mc-scenarios size-pick"
          role="group"
          aria-label="Scenario"
        >
          {method.scenarios.map((candidate) => {
            const warned =
              scenarioWarnings(scenarioEvidence(candidate)).length > 0;
            return (
              <button
                key={candidate.id}
                type="button"
                data-scenario={candidate.id}
                aria-pressed={candidate.id === scenario?.id}
                onClick={() => onScenario(candidate.id)}
              >
                {candidate.label}
                {warned && (
                  <span
                    className="n4mc-warn-mark"
                    title="This scenario carries stochastic or seed warnings"
                  >
                    <span aria-hidden="true"> ⚠</span>
                    <span className="n4mc-sr"> has evidence warnings</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
      {scenario ? (
        <ScenarioPanel scenario={scenario} metric={metric} />
      ) : (
        <p className="n4mc-none">
          No scenario was measured for this method in this evidence set.
        </p>
      )}
    </div>
  );
}

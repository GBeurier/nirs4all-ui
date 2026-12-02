/**
 * Visualization 1 of the catalog: the check-outcome meter — a stacked
 * proportional bar of recorded check outcomes for one gate, always paired with
 * a visible textual tally (the bar itself is decorative). The same glyph
 * vocabulary as the old explorer is kept: ✓ pass, ▲ fail, ↔ informational,
 * ∅ unavailable, · NR (not recorded / unobserved).
 */
import type { CheckOutcome, CheckTally } from "./evidence.js";

export const outcomeGlyphs: Record<CheckOutcome, string> = {
  pass: "✓",
  fail: "▲",
  informational: "↔",
  unavailable: "∅",
};

export const outcomeLabels: Record<CheckOutcome, string> = {
  pass: "pass",
  fail: "fail",
  informational: "informational",
  unavailable: "unavailable",
};

const segmentOrder: readonly CheckOutcome[] = [
  "pass",
  "fail",
  "informational",
  "unavailable",
];

/** Full-sentence tally with explicit units, used for titles and long text. */
export function tallyText(tally: CheckTally): string {
  if (tally.recorded === 0) {
    return tally.unobserved > 0
      ? `no checks recorded · ${tally.unobserved} comparator rows unchecked`
      : "no comparator rows in this evidence set";
  }
  const parts: string[] = [];
  if (tally.evaluated > 0) {
    parts.push(`${tally.pass} of ${tally.evaluated} evaluated checks pass`);
    if (tally.fail > 0) parts.push(`${tally.fail} fail`);
  } else {
    parts.push("no evaluated checks");
  }
  if (tally.informational > 0)
    parts.push(`${tally.informational} informational`);
  if (tally.unavailable > 0) parts.push(`${tally.unavailable} unavailable`);
  if (tally.unobserved > 0) parts.push(`${tally.unobserved} not recorded`);
  return parts.join(" · ");
}

/** Compact visible tally; the legend defines the terms (info, n/a, NR). */
export function shortTallyText(tally: CheckTally): string {
  if (tally.recorded === 0) {
    return tally.unobserved > 0 ? `NR ×${tally.unobserved}` : "no rows";
  }
  const parts: string[] = [];
  if (tally.evaluated > 0) parts.push(`${tally.pass}/${tally.evaluated} pass`);
  if (tally.fail > 0) parts.push(`${tally.fail} fail`);
  if (tally.informational > 0) parts.push(`${tally.informational} info`);
  if (tally.unavailable > 0) parts.push(`${tally.unavailable} n/a`);
  if (tally.unobserved > 0) parts.push(`${tally.unobserved} NR`);
  return parts.join(" · ");
}

export interface OutcomeMeterProps {
  label: string;
  glyph?: string;
  tally: CheckTally;
}

export function OutcomeMeter({ label, glyph, tally }: OutcomeMeterProps) {
  const total = tally.recorded + tally.unobserved;
  return (
    <div className="n4mc-meter pmeter" title={`${label}: ${tallyText(tally)}`}>
      <span className="n4mc-meter-label pm-label">
        {glyph && <span aria-hidden="true">{glyph} </span>}
        {label}
      </span>
      <span className="n4mc-meter-bar pm-bar" aria-hidden="true">
        {total > 0 ? (
          <>
            {segmentOrder.map((outcome) =>
              tally[outcome] > 0 ? (
                <i
                  key={outcome}
                  className={`n4mc-seg-${outcome}`}
                  style={{ width: `${(tally[outcome] / total) * 100}%` }}
                />
              ) : null,
            )}
            {tally.unobserved > 0 && (
              <i
                className="n4mc-seg-unobserved"
                style={{ width: `${(tally.unobserved / total) * 100}%` }}
              />
            )}
          </>
        ) : (
          <i className="n4mc-seg-empty" style={{ width: "100%" }} />
        )}
      </span>
      <span className="n4mc-meter-meta pm-meta">{shortTallyText(tally)}</span>
    </div>
  );
}

/** Visible legend for the check vocabulary, shared by catalog and matrix. */
export function CheckLegend() {
  return (
    <p className="n4mc-legend legend">
      <strong>Checks</strong>
      <span className="n4mc-term n4mc-term-pass">
        <i aria-hidden="true" />✓ pass
      </span>
      <span className="n4mc-term n4mc-term-fail">
        <i aria-hidden="true" />▲ fail
      </span>
      <span className="n4mc-term n4mc-term-informational">
        <i aria-hidden="true" />↔ info — informational, not a gate
      </span>
      <span className="n4mc-term n4mc-term-unavailable">
        <i aria-hidden="true" />∅ n/a — unavailable
      </span>
      <span className="n4mc-term n4mc-term-unobserved">
        <i aria-hidden="true" />· NR — not recorded (unobserved)
      </span>
      <span className="n4mc-legend-note">
        Counts are per recorded check inside one scenario; scenarios are never
        averaged and no method is claimed entirely validated.
      </span>
    </p>
  );
}

export interface CheckChipProps {
  /** Short gate name shown in the chip, e.g. "ref" or "native". */
  gate: string;
  outcome: CheckOutcome | undefined;
}

export function CheckChip({ gate, outcome }: CheckChipProps) {
  if (!outcome) {
    return (
      <span
        className="n4mc-chip n4mc-chip-nr"
        title={`${gate} check: not recorded in this evidence set`}
      >
        <span className="n4mc-gly" aria-hidden="true">
          ·
        </span>
        {gate} NR
      </span>
    );
  }
  return (
    <span
      className={`n4mc-chip n4mc-chip-${outcome}`}
      title={`${gate} check: ${outcomeLabels[outcome]}`}
    >
      <span className="n4mc-gly" aria-hidden="true">
        {outcomeGlyphs[outcome]}
      </span>
      {gate} {outcomeLabels[outcome]}
    </span>
  );
}

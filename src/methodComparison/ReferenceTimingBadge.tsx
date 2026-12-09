import type { nativeReferenceScore } from "./canonicalReference.js";
import { compactNumber } from "./measurementDisplay.js";

type ReferenceTiming = NonNullable<ReturnType<typeof nativeReferenceScore>>["timing"];

export function ReferenceTimingBadge({ timing, selfReference, mode }: {
  timing: ReferenceTiming;
  selfReference: boolean;
  mode?: "CLI" | "n4a";
}) {
  const help = selfReference ? "n4m C++ is this method’s timing baseline."
    : timing ? [mode ? `${mode} C++ speed relative to the reference (reference time divided by C++ time)`
      : "Reference elapsed time divided by direct n4m C++ elapsed time",
      timing.archived && "Archived single runs on matching inputs and timing scope",
      timing.scope, timing.archived ? timing.scenario.label : timing.scenario.comparisonProtocol ?? timing.scenario.label,
      `n = ${timing.count}`, timing.scenario.hardware?.cpu].filter(Boolean).join(" · ")
      : mode ? `No matched elapsed time recorded for ${mode}`
        : "No matched timing is recorded for this reference and direct n4m C++.";
  const multiplier = timing && `${timing.archived ? "≈" : ""}${compactNumber(timing.multiplier)}×`;
  const size = mode ? 12 : 14;

  return <span className="n4mc-reference-time" title={help}>
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
      <circle cx="8" cy="9" r="5" /><path d="M6 1.5h4M8 4V1.5m0 4.5v3l2 1m1.5-6 1 1" />
    </svg>
    <span>{mode ? <><span className="n4mc-sr">C++ speed relative to reference </span>{multiplier ?? "—"}</>
      : selfReference ? "1× · C++ baseline" : multiplier
      ? <>Reference time <b>{multiplier} C++ time</b></>
      : "No matched timing"}</span>
  </span>;
}

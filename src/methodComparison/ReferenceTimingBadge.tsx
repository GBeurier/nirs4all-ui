import type { nativeReferenceScore } from "./canonicalReference.js";
import { compactNumber } from "./measurementDisplay.js";

type ReferenceTiming = NonNullable<ReturnType<typeof nativeReferenceScore>>["timing"];

export function ReferenceTimingBadge({ timing, selfReference }: {
  timing: ReferenceTiming;
  selfReference: boolean;
}) {
  const help = selfReference ? "n4m C++ is this method’s timing baseline."
    : timing ? ["Reference elapsed time divided by direct n4m C++ elapsed time",
      timing.scope, timing.scenario.comparisonProtocol ?? timing.scenario.label,
      `n = ${timing.count}`, timing.scenario.hardware?.cpu].filter(Boolean).join(" · ")
      : "No matched timing is recorded for this reference and direct n4m C++.";

  return <span className="n4mc-reference-time" title={help}>
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
      <circle cx="8" cy="9" r="5" /><path d="M6 1.5h4M8 4V1.5m0 4.5v3l2 1m1.5-6 1 1" />
    </svg>
    <span>{selfReference ? "1× · C++ baseline" : timing
      ? <>Reference time <b>{compactNumber(timing.multiplier)}× C++ time</b></>
      : "No matched timing"}</span>
  </span>;
}

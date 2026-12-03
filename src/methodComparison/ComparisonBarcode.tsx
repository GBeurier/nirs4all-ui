/**
 * Parity strip of a method card: one reference mark, then one thin bar per
 * binding or native compute variant, then one per third-party implementation.
 *
 * Each group reads the owner-recorded check in its own direction:
 * - Ref: the primary implementation (native) against the reference;
 * - Bindings: bindings and native variants against native;
 * - Third party: against the reference, or against native when the scenario
 *   has no reference or the owner declares the reference non-replayable.
 *
 * Unavailable and unrecorded checks stay grey. Orange is reserved for facts the
 * owner states explicitly (an informational verdict, a non-replayable
 * reference); it is never derived from `stochastic` or seed metadata.
 */
import type { MethodEvidence } from "./evidence.js";
import { shortName } from "./measurementDisplay.js";
import type {
  ComparisonCheck,
  ComparisonMeasurement,
  ComparisonMethod,
} from "./types.js";

export type ParityStatus = "pass" | "fail" | "nuance" | "pending";
export type ReferenceKind = "reference" | "original" | "missing";

type Outcome = ComparisonCheck | "unrecorded";
type Counts = Record<Outcome, number>;

export interface ParityBar {
  key: string;
  status: ParityStatus;
  /** Text alternative: implementation, comparison basis and per-scenario counts. */
  summary: string;
}

export interface ParityReference {
  kind: ReferenceKind;
  status: ParityStatus;
  summary: string;
}

export interface ParityStrip {
  reference: ParityReference;
  bindings: ParityBar[];
  thirdParty: ParityBar[];
}

const outcomeOrder: readonly Outcome[] = [
  "fail",
  "informational",
  "pass",
  "unavailable",
  "unrecorded",
];
const outcomeWords: Record<Outcome, string> = {
  fail: "failed",
  informational: "informational",
  pass: "passed",
  unavailable: "unavailable",
  unrecorded: "not recorded",
};
const statusWords: Record<ParityStatus, string> = {
  pass: "passed",
  fail: "failed",
  nuance: "informational only, not a pass or fail verdict",
  pending: "not checked",
};

function emptyCounts(): Counts {
  return { fail: 0, informational: 0, pass: 0, unavailable: 0, unrecorded: 0 };
}

function countsText(counts: Counts): string {
  return outcomeOrder
    .filter((outcome) => counts[outcome] > 0)
    .map((outcome) => `${counts[outcome]} ${outcomeWords[outcome]}`)
    .join(", ");
}

/** Summarize all recorded scenarios without hiding an incomplete comparison. */
function fold(counts: Counts, nuance = false): ParityStatus {
  if (counts.fail > 0) return "fail";
  if (nuance || counts.informational > 0) return "nuance";
  if (counts.unavailable > 0 || counts.unrecorded > 0) return "pending";
  if (counts.pass > 0) return "pass";
  return "pending";
}

function identity(row: ComparisonMeasurement): string {
  return [row.name, row.language, row.version ?? ""].join("|");
}

function displayName(row: ComparisonMeasurement): string {
  return `${shortName(row.name)} (${row.language})`;
}

interface BarDraft {
  name: string;
  counts: Counts;
  bases: Set<string>;
}

function record(
  drafts: Map<string, BarDraft>,
  row: ComparisonMeasurement,
  basis: string,
  outcome: ComparisonCheck | undefined,
): void {
  const key = identity(row);
  const draft = drafts.get(key) ?? {
    name: displayName(row),
    counts: emptyCounts(),
    bases: new Set<string>(),
  };
  draft.counts[outcome ?? "unrecorded"] += 1;
  draft.bases.add(basis);
  drafts.set(key, draft);
}

function bars(drafts: Map<string, BarDraft>): ParityBar[] {
  return [...drafts].map(([key, { name, counts, bases }]) => {
    const status = fold(counts);
    return {
      key,
      status,
      summary: `${name} vs ${[...bases].join(" or ")}: ${statusWords[status]} (${countsText(counts)})`,
    };
  });
}

export function parityStrip(method: ComparisonMethod): ParityStrip {
  const category = method.validation?.category ?? null;
  const nonReplayable = category === "nonreplayable_reference";
  const referenceCounts = emptyCounts();
  const referenceNames = new Set<string>();
  let primaryIsBinding = false;
  const bindings = new Map<string, BarDraft>();
  const thirdParty = new Map<string, BarDraft>();

  for (const scenario of method.scenarios) {
    const primary =
      scenario.native ?? scenario.variants.find((row) => row.primaryBinding);
    if (scenario.reference) {
      referenceNames.add(shortName(scenario.reference.name));
      referenceCounts[primary?.referenceCheck ?? "unrecorded"] += 1;
      if (primary && !scenario.native) primaryIsBinding = true;
    }
    for (const row of scenario.variants) {
      // A binding standing in for a missing native is the Ref mark's subject.
      if (row === primary) continue;
      record(
        bindings,
        row,
        "native",
        scenario.native ? row.nativeCheck : undefined,
      );
    }
    const againstNative = !scenario.reference || nonReplayable;
    for (const row of scenario.libraries) {
      record(
        thirdParty,
        row,
        againstNative ? "native" : "reference",
        againstNative
          ? scenario.native
            ? row.nativeCheck
            : undefined
          : row.referenceCheck,
      );
    }
  }

  let reference: ParityReference;
  if (category === "original") {
    reference = {
      kind: "original",
      status: "pending",
      summary: "Original method: no external reference to compare against",
    };
  } else if (referenceNames.size > 0) {
    const status = fold(referenceCounts, nonReplayable);
    const subject = primaryIsBinding ? "Primary implementation" : "Native";
    const headline =
      status === "nuance" && nonReplayable
        ? "the reference cannot be replayed exactly"
        : statusWords[status];
    reference = {
      kind: "reference",
      status,
      summary: `${subject} vs reference ${[...referenceNames].join(", ")}: ${headline} (${countsText(referenceCounts)})`,
    };
  } else if (nonReplayable) {
    reference = {
      kind: "reference",
      status: "nuance",
      summary:
        "The reference cannot be replayed exactly; no reference measurement recorded",
    };
  } else {
    reference = {
      kind: "missing",
      status: "pending",
      summary: "No reference recorded",
    };
  }
  return { reference, bindings: bars(bindings), thirdParty: bars(thirdParty) };
}

type ReferenceMark = ParityStatus | "original" | "missing";

const referenceGlyphs: Record<ReferenceMark, string> = {
  pass: "✓",
  fail: "✕",
  nuance: "≈",
  pending: "?",
  original: "",
  missing: "∅",
};

const parityLabels = {
  pass: "Agrees within tolerance",
  fail: "Diverges",
  nuance: "Scientific caveat",
  pending: "Check pending",
  original: "Original method",
  missing: "Reference missing",
} satisfies Record<ReferenceMark, string>;

function ReferenceSymbol({ mark, title }: { mark: ReferenceMark; title?: string }) {
  return (
    <i className={`n4mc-parity-ref is-${mark}`} title={title}>
      {referenceGlyphs[mark]}
    </i>
  );
}

export function ParityLegend() {
  const outcomes = ["pass", "fail", "nuance", "pending"] as const;
  const references = ["original", "missing"] as const;
  return (
    <div className="n4mc-parity n4mc-parity-legend" aria-label="Parity icon legend" role="group">
      <strong>Parity</strong>
      <ul>
        {outcomes.map((mark) => (
          <li key={mark}>
            <span className="n4mc-parity-example" aria-hidden="true">
              <ReferenceSymbol mark={mark} />
              <i className={`n4mc-parity-bar is-${mark}`} />
            </span>
            {parityLabels[mark]}
          </li>
        ))}
        {references.map((mark) => (
          <li key={mark}>
            <span className="n4mc-parity-example" aria-hidden="true">
              <ReferenceSymbol mark={mark} />
            </span>
            {parityLabels[mark]}
          </li>
        ))}
      </ul>
      <details>
        <summary>What is compared?</summary>
        <dl>
          <div><dt>Ref</dt><dd>Native Methods against the external reference.</dd></div>
          <div><dt>Bindings</dt><dd>Each binding and compute variant against the portable native build.</dd></div>
          <div><dt>Third party</dt><dd>Each alternative library against the reference, or against native Methods when a comparable reference is unavailable.</dd></div>
          <div><dt>Scientific caveat</dt><dd>An explicitly limited comparison, such as a reference with an inaccessible random state.</dd></div>
        </dl>
      </details>
    </div>
  );
}

function BarGroup({
  label,
  description,
  items,
}: {
  label: string;
  description: string;
  items: ParityBar[];
}) {
  return (
    <div className="n4mc-parity-group">
      <span className="n4mc-parity-track" aria-hidden="true">
        {items.map((bar) => (
          <i
            key={bar.key}
            className={`n4mc-parity-bar is-${bar.status}`}
            title={bar.summary}
          />
        ))}
        {items.length === 0 && (
          <span className="n4mc-parity-none" title={`${description}: none recorded`}>
            –
          </span>
        )}
      </span>
      <span className="n4mc-parity-label" aria-hidden="true">
        {label}
      </span>
      <span className="n4mc-sr">
        {`${description}: ${items.length ? items.map((bar) => bar.summary).join("; ") : "none recorded"}.`}
      </span>
    </div>
  );
}

export function ComparisonBarcode({ evidence }: { evidence: MethodEvidence }) {
  const { reference, bindings, thirdParty } = parityStrip(evidence.method);
  const mark = reference.kind === "reference" ? reference.status : reference.kind;
  return (
    <div
      className="n4mc-card-checks n4mc-parity"
      role="group"
      aria-label="Parity checks"
    >
      <div className="n4mc-parity-group">
        <span className="n4mc-parity-track" aria-hidden="true">
          <ReferenceSymbol mark={mark} title={reference.summary} />
        </span>
        <span className="n4mc-parity-label" aria-hidden="true">
          Ref
        </span>
        <span className="n4mc-sr">{`Reference parity: ${reference.summary}.`}</span>
      </div>
      <BarGroup
        label="Bindings"
        description="Bindings and native variants"
        items={bindings}
      />
      <BarGroup
        label="Third party"
        description="Third-party implementations"
        items={thirdParty}
      />
    </div>
  );
}

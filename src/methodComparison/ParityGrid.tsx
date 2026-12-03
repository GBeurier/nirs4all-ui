/** Summarize the owner-recorded comparisons by implementation. */
import { implementationType, primaryMeasurements } from "./evidence.js";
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

export interface ParityCell {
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

export interface ParityChecks {
  reference: ParityReference;
  bindings: ParityCell[];
  variants: ParityCell[];
  thirdParty: ParityCell[];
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

function bars(drafts: Map<string, BarDraft>): ParityCell[] {
  return [...drafts].map(([key, { name, counts, bases }]) => {
    const status = fold(counts);
    return {
      key,
      status,
      summary: `${name} vs ${[...bases].join(" or ")}: ${statusWords[status]} (${countsText(counts)})`,
    };
  });
}

export function parityChecks(method: ComparisonMethod): ParityChecks {
  const category = method.validation?.category ?? null;
  const nonReplayable = category === "nonreplayable_reference";
  const referenceCounts = emptyCounts();
  const referenceNames = new Set<string>();
  let primaryIsBinding = false;
  const bindings = new Map<string, BarDraft>();
  const variants = new Map<string, BarDraft>();
  const thirdParty = new Map<string, BarDraft>();

  for (const scenario of method.scenarios) {
    const primary = primaryMeasurements(scenario);
    if (scenario.reference) {
      referenceNames.add(shortName(scenario.reference.name));
      if (!primary.length) referenceCounts.unrecorded += 1;
      for (const row of primary)
        referenceCounts[row.referenceCheck ?? "unrecorded"] += 1;
      if (primary.length && !scenario.native) primaryIsBinding = true;
    }
    for (const row of scenario.variants) {
      if (primary.includes(row)) continue;
      record(
        implementationType(row) === "build" ? variants : bindings,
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
  return { reference, bindings: bars(bindings), variants: bars(variants), thirdParty: bars(thirdParty) };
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

export function ReferenceSymbol({ mark, title }: { mark: ReferenceMark; title?: string }) {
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
          <div><dt>Bindings and variants</dt><dd>Each binding or compute variant against the portable native build.</dd></div>
          <div><dt>Third party</dt><dd>Each alternative library against the reference, or against native Methods when a comparable reference is unavailable.</dd></div>
          <div><dt>Scientific caveat</dt><dd>An explicitly limited comparison, such as a reference with an inaccessible random state.</dd></div>
        </dl>
      </details>
    </div>
  );
}

function CheckGroup({
  label,
  description,
  items,
}: {
  label: string;
  description: string;
  items: ParityCell[];
}) {
  return (
    <span className="n4mc-parity-group">
      <span className="n4mc-parity-track" aria-hidden="true">
        {items.map((bar) => <ReferenceSymbol key={bar.key} mark={bar.status} title={bar.summary} />)}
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
    </span>
  );
}

export function ParityGrid({ strip }: { strip: ParityChecks }) {
  return (
    <span
      className="n4mc-card-checks n4mc-parity"
      role="group"
      aria-label="Parity checks"
    >
      <CheckGroup
        label="Third party"
        description="Third-party implementations"
        items={strip.thirdParty}
      />
      <CheckGroup
        label="Bindings"
        description="Bindings"
        items={strip.bindings}
      />
      <CheckGroup
        label="Variants"
        description="Native compute variants"
        items={strip.variants}
      />
    </span>
  );
}

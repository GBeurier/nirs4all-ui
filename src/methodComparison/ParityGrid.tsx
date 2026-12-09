/** Summarize the owner-recorded comparisons by implementation. */
import {
  bindingComparison, implementationType, isBindingConformanceOnly, isDefaultBinding, primaryMeasurements, nativeCppRun,
} from "./evidence.js";
import { callableIdentity, compactReference, comparatorLabel, shortName } from "./measurementDisplay.js";
import { canonicalBaseline, canonicalComparison, referenceMeasurementMissing, variantComparison } from "./canonicalReference.js";
import type {
  ComparisonCheck,
  ComparisonMeasurement,
  ComparisonMethod,
  ComparisonScenario,
} from "./types.js";

export type ParityStatus = "pass" | "fail" | "partial" | "nuance" | "pending";
export type ReferenceKind = "reference" | "original" | "missing";

type Outcome = ComparisonCheck | "unrecorded";
type Counts = Record<Outcome, number>;

export interface ParityCell {
  key: string;
  status: ParityStatus;
  /** Text alternative: implementation, comparison basis and per-scenario counts. */
  summary: string;
  modelTooltip?: string;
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
  partial: "partially validated",
  nuance: "informational only, not a pass or fail verdict",
  pending: "not checked",
};

function emptyCounts(): Counts {
  return { fail: 0, informational: 0, pass: 0, unavailable: 0, unrecorded: 0 };
}

/** Without a canonical reference, an unrecorded check was not reported by the owner. With one, it was not compared with it. */
function countsText(counts: Counts, unrecorded = outcomeWords.unrecorded): string {
  return outcomeOrder
    .filter((outcome) => counts[outcome] > 0)
    .map((outcome) => `${counts[outcome]} ${outcome === "unrecorded" ? unrecorded : outcomeWords[outcome]}`)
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
  return [row.name, row.language, row.version ?? "", ...[callableIdentity(row.symbol), row.comparisonProfile].filter(Boolean)].join("|");
}

function displayName(row: ComparisonMeasurement): string {
  return `${shortName(row.name)} (${row.language})${row.comparisonProfile ? ` · ${row.comparisonProfile}` : ""}`;
}

const nativeBindings = [
  ["python", "Python"], ["r", "R"], ["js_wasm", "WASM"], ["octave", "Octave"], ["rust", "Rust"],
] as const;

interface BarDraft {
  name: string;
  models: Set<string>;
  counts: Counts;
  bases: Set<string>;
  reviewedFailures: number;
}

function record(
  drafts: Map<string, BarDraft>,
  row: ComparisonMeasurement,
  basis: string,
  outcome: ComparisonCheck | undefined,
  group?: { key: string; name: string },
): void {
  const key = group?.key ?? identity(row);
  const draft = drafts.get(key) ?? {
    name: group?.name ?? displayName(row),
    models: new Set<string>(),
    counts: emptyCounts(),
    bases: new Set<string>(),
    reviewedFailures: 0,
  };
  draft.models.add([...new Set([row.implementationName ?? row.name, row.symbol, row.version, row.language, row.comparisonProfile].filter(Boolean))].join(" · "));
  draft.counts[outcome ?? "unrecorded"] += 1;
  if (outcome === "fail" && row.implementationType !== "build" && row.reviewedReferenceLimit) draft.reviewedFailures++;
  draft.bases.add(basis);
  drafts.set(key, draft);
}

function bars(drafts: Map<string, BarDraft>, unrecorded?: string): ParityCell[] {
  return [...drafts].map(([key, { name, models, counts, bases, reviewedFailures }]) => {
    const status = counts.pass && counts.fail && counts.fail === reviewedFailures ? "partial" : fold(counts);
    return {
      key,
      status,
      summary: `${name} vs ${[...bases].join(" or ")}: ${statusWords[status]} (${countsText(counts, unrecorded)})`,
      modelTooltip: [...models].join(" / "),
    };
  });
}

function bindingCheck(scenario: ComparisonScenario, row: ComparisonMeasurement, canonical: boolean, nativeOnly: boolean, sdk: boolean) {
  if (!canonical) return bindingComparison(scenario, row, nativeOnly, sdk);
  const reference = canonicalComparison(scenario, row, sdk);
  if (reference.outcome && reference.outcome !== "unavailable") return reference;
  const direct = (scenario.canonicalReferenceOperand === "reference" && nativeCppRun(scenario)?.referenceCheck)
    || row.bindingConformance?.basis.startsWith("standalone n4m C++ ");
  if (!sdk && !direct) return reference;
  const matched = bindingComparison(scenario, row, true, sdk);
  return matched?.difference ? matched : reference;
}

export function parityChecks(method: ComparisonMethod, sdk = false): ParityChecks {
  const category = method.validation?.category ?? null;
  const canonical = method.canonicalReference;
  const nonReplayable = category === "nonreplayable_reference";
  const nativeOnly = nonReplayable || category === "original";
  const audited = method.bindingValidation?.[sdk ? "n4a" : "native"];
  const complete = audited && (method.validation?.status === "validated" || method.validation?.status === "partial");
  const referenceCounts = emptyCounts();
  const referenceNames = new Set<string>();
  const unmatchedReferences = new Set<string>();
  const standaloneControls = new Set<string>();
  let unmatchedScenarios = 0;
  const bindings = new Map<string, BarDraft>();
  const variants = new Map<string, BarDraft>();
  const thirdParty = new Map<string, BarDraft>();

  for (const scenario of method.scenarios) {
    // A run between bindings only is outside the canonical comparison, so it cannot be a canonical comparison that was not made.
    if (canonical && isBindingConformanceOnly(scenario)) continue;
    const primary = canonical ? [nativeCppRun(scenario)].filter(row => row !== undefined) : primaryMeasurements(scenario, sdk);
    const baseline = canonical ? canonicalBaseline(scenario, sdk) : undefined;
    if (canonical?.kind === "external" && baseline) {
      const { library, method: name } = compactReference(canonical.measurement);
      referenceNames.add([library, name].filter(Boolean).join(" "));
      for (const row of primary)
        referenceCounts[canonicalComparison(scenario, row, sdk).outcome ?? "unrecorded"] += 1;
    } else if (canonical?.kind === "external" && referenceMeasurementMissing(scenario)) {
      // The owner declared this comparison, so the absent reference measurement keeps the mark pending.
      referenceCounts.unrecorded += 1;
    } else if (!canonical && scenario.reference) {
      const { library, method } = compactReference(scenario.reference);
      const name = [library, method].filter(Boolean).join(" ");
      if (sdk && scenario.reference.standaloneControl) {
        standaloneControls.add(name);
      } else if (primary.length || sdk) {
        referenceNames.add(name);
        if (!primary.length) referenceCounts.unrecorded += 1;
      } else {
        unmatchedReferences.add(name);
        unmatchedScenarios += 1;
      }
      if (!sdk || !scenario.reference.standaloneControl) {
        for (const row of primary) referenceCounts[row.referenceCheck ?? "unrecorded"] += 1;
      }
    }
    for (const row of scenario.variants) {
      if (row === baseline || primary.includes(row) || (canonical && row.executionRoute === "native_c_abi" && !row.implementationType)) continue;
      if (implementationType(row) === "build") {
        const { comparator, outcome } = variantComparison(scenario, row);
        if (complete && (!outcome || outcome === "unavailable")) continue;
        if (canonical || (outcome && outcome !== "unavailable"))
          record(variants, row, comparator ? comparatorLabel(comparator) : "portable n4m", outcome);
        continue;
      }
      if (!isDefaultBinding(row) && row.bindingRoute !== "rust_dynamic") continue;
      const check = bindingCheck(scenario, row, Boolean(canonical), nativeOnly, sdk);
      const conformance = !canonical && !check?.outcome && row.bindingConformance;
      const outcome = check?.outcome ?? (conformance ? conformance.outcome : undefined);
      if (!canonical && (!outcome || outcome === "unavailable")) continue;
      const rust = row.bindingRoute === "rust_linked" || row.bindingRoute === "rust_dynamic";
      const fallback = nativeBindings.find(([, language]) => language === row.language)?.[0];
      const key = rust ? "rust" : row.bindingRoute ?? fallback ?? identity(row);
      const target = conformance ? conformance.basis
        : (check?.comparator === scenario.reference && Boolean(scenario.reference)) || (canonical && !check?.comparator)
        ? "reference" : sdk ? "portable n4m pipeline" : "C++";
      const basis = rust ? `${target} (${row.bindingRoute === "rust_linked" ? "linked" : "dynamic"})` : target;
      record(bindings, row, basis, outcome, { key, name: rust ? "Rust" : row.language });
    }
    for (const row of scenario.native && (sdk || scenario.native.primaryBinding) ? [scenario.native] : []) {
      const language = row.language === "JavaScript" ? "WASM" : row.language;
      const route = nativeBindings.find(([, name]) => name === language)?.[0];
      if (row === baseline || (canonical && primary.includes(row))) continue;
      const check = bindingCheck(scenario, row, Boolean(canonical), nativeOnly, sdk);
      const target = (check?.comparator === scenario.reference && Boolean(scenario.reference)) || (canonical && !check?.comparator)
        ? "reference" : sdk ? "portable n4m pipeline" : "C++";
      if (route && (canonical || check?.outcome)) record(bindings, row, target, check?.outcome, { key: route, name: language });
    }
    const againstNative = !scenario.reference || nativeOnly || (sdk && scenario.reference.standaloneControl);
    if (!complete && canonical && scenario.reference && scenario.reference !== baseline && !scenario.reference.standaloneControl
        && !scenario.reference.analyticalControl && !scenario.reference.referenceOtherVersion
        && scenario.canonicalReferenceOperand !== "reference") {
      record(thirdParty, scenario.reference, "reference", undefined);
    }
    for (const row of scenario.libraries) {
      if (row.canonicalImplementation || row.analyticalControl) continue;
      const edge = canonical ? canonicalComparison(scenario, row, sdk) : undefined;
      const alternate = canonical && scenario.recordedComparator && !edge?.outcome && !scenario.reference?.standaloneControl
        && row.referenceCheck ? scenario.reference : undefined;
      const outcome = canonical ? edge?.outcome ?? (alternate ? row.referenceCheck : undefined)
        : againstNative ? primary.length ? row.nativeCheck : undefined : row.referenceCheck;
      if ((!outcome && row.referenceOtherVersion) || (complete && (!outcome || outcome === "unavailable"))) continue;
      record(thirdParty, row, alternate ? comparatorLabel(alternate) : canonical || !againstNative ? "reference" : "native", outcome);
    }
  }

  if (!referenceNames.size) {
    for (const name of unmatchedReferences) referenceNames.add(name);
    referenceCounts.unrecorded += unmatchedScenarios;
  }

  let reference: ParityReference;
  if (canonical?.kind === "native" || category === "original") {
    reference = {
      kind: "original",
      status: "pending",
      summary: canonical ? "n4m C++ is the reference" : "Original method: no external reference to compare against",
    };
  } else if (referenceNames.size > 0) {
    const qualification = sdk && referenceCounts.pass > 0
      ? { ...referenceCounts, informational: 0 }
      : referenceCounts;
    const knownLimit = (sdk ? method.pipelineValidation : method.validation)?.status === "partial";
    const status = knownLimit && qualification.pass > 0 && qualification.fail > 0
      ? "partial" : fold(qualification, nonReplayable);
    const subject = "n4m C++";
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
  } else if (standaloneControls.size) {
    reference = {
      kind: "reference",
      status: "pending",
      summary: `SDK reference run missing · tested against standalone control ${[...standaloneControls].join(", ")}`,
    };
  } else {
    reference = {
      kind: "missing",
      status: "pending",
      summary: "No reference recorded",
    };
  }
  const notCompared = canonical ? "not compared with the reference" : undefined;
  const bindingCells = bars(bindings, notCompared);
  const controls = nativeBindings.flatMap(([key, name]): ParityCell[] => {
    const coverage = audited?.[key];
    if (coverage?.state === "na") return [];
    const recorded = bindingCells.find(cell => cell.key === key);
    if (coverage) return [{ key, status: coverage.state === "caveat" ? "nuance" : coverage.state,
      summary: `${name} · ${coverage.detail}`, ...(recorded?.modelTooltip && { modelTooltip: recorded.modelTooltip }) }];
    return [recorded
      ?? { key, status: "pending", summary: `${name}: ${sdk ? "pipeline comparison not recorded" : "check pending"}` }];
  });
  return {
    reference,
    bindings: !sdk || method.scenarios.length ? controls : [],
    variants: bars(variants, notCompared),
    thirdParty: bars(thirdParty, notCompared),
  };
}

type ReferenceMark = ParityStatus | "original" | "missing";

const referenceGlyphs: Record<ReferenceMark, string> = {
  pass: "",
  fail: "",
  partial: "◐",
  nuance: "≈",
  pending: "·",
  original: "",
  missing: "∅",
};

const parityLabels = {
  pass: "Agrees within tolerance",
  fail: "Diverges",
  partial: "Partially validated",
  nuance: "Limited comparison",
  pending: "Check pending",
  original: "Original method",
  missing: "Reference missing",
} satisfies Record<ReferenceMark, string>;

export function ReferenceSymbol({ mark, title }: { mark: ReferenceMark; title?: string }) {
  return (
    <i className={`n4mc-parity-ref is-${mark}`} title={title}>
      {mark === "pass" || mark === "fail" ? <svg viewBox="0 0 12 12" fill="none" aria-hidden="true">
        <path d={mark === "pass" ? "M2.5 6.3 4.8 8.6 9.5 3.8" : "m3.3 3.3 5.4 5.4m0-5.4L3.3 8.7"}
          stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
      </svg> : referenceGlyphs[mark]}
    </i>
  );
}

export function ParityLegend() {
  const outcomes = ["pass", "partial", "fail", "nuance", "pending"] as const;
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
          <div><dt>Reference</dt><dd>Each method has one reference in CLI and n4a, identified by its callable and version. For a method without an external implementation, n4m C++ is the reference. An SDK recipe has no single native operation, so each of its scopes is checked against its own control.</dd></div>
          <div><dt>C++</dt><dd>Each mode shows the measured difference between n4m C++ and the reference. Beside the reference name, the stopwatch shows its elapsed time divided by the direct C++ time on matched inputs.</dd></div>
          <div><dt>Bindings</dt><dd>Python, R, WASM, Octave and Rust are checked against the reference or a matching portable n4m run. Rust groups both linkage modes.</dd></div>
          <div><dt>Variants</dt><dd>Compute builds are checked against portable n4m in the selected execution mode. The comparison names C++ when its recorded output is the measured baseline or matches it exactly.</dd></div>
          <div><dt>Third party</dt><dd>Other implementations of the method compared with the same reference.</dd></div>
          <div><dt>Limited comparison</dt><dd>The protocols differ or the comparison has no compatible acceptance rule.</dd></div>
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
  const priority: Record<ParityStatus, number> = { fail: 0, partial: 1, nuance: 2, pending: 3, pass: 4 };
  const visible = items.length > 6
    ? [...items].sort((a, b) => priority[a.status] - priority[b.status]).slice(0, 5)
    : items;
  return (
    <span className="n4mc-parity-group" data-check-group={label}>
      <span className="n4mc-parity-label" aria-hidden="true">
        {label}
      </span>
      <span className="n4mc-parity-track" aria-hidden="true">
        {visible.map((bar) => <ReferenceSymbol key={bar.key} mark={bar.status} title={[bar.modelTooltip, bar.summary].filter(Boolean).join(" · ")} />)}
        {items.length > visible.length && (
          <span className="n4mc-parity-more" title="More checks in the comparison table">+{items.length - visible.length}</span>
        )}
      </span>
      <span className="n4mc-sr">
        {`${description}: ${items.map((bar) => [bar.modelTooltip, bar.summary].filter(Boolean).join(" · ")).join("; ")}.`}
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
      {strip.bindings.length > 0 && <CheckGroup
        label="Bindings"
        description="Bindings"
        items={strip.bindings}
      />}
      {strip.variants.length > 0 && <CheckGroup
        label="Variants"
        description="Compute variants"
        items={strip.variants}
      />}
      {strip.thirdParty.length > 0 && <CheckGroup
        label="Third party"
        description="Third-party implementations"
        items={strip.thirdParty}
      />}
    </span>
  );
}

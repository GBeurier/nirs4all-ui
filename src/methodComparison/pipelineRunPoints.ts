import { compareImplementationRoles, comparisonRows } from "./documentationTable.js";
import { canonicalBaseline } from "./canonicalReference.js";
import { archivedTimingLabel, callableIdentity, compactReference, comparatorLabel, pairedSpeed, shortName } from "./measurementDisplay.js";
import type { CanonicalReference, ComparisonMeasurement, ComparisonScenario, MethodCategory } from "./types.js";

interface ArchiveLink {
  path: string;
  label?: string;
}

export interface PipelineRunCase {
  id: string;
  label: string;
  native: string;
  reference: string;
  variantArchives?: ArchiveLink[];
  libraryArchives?: ArchiveLink[];
}

export interface PipelineRunPoint {
  archive: string;
  scenario: string;
  dataset: string;
  implementation: string;
  implementationId?: string;
  role: string;
  language: string;
  version?: string;
  comparison?: string;
  comparisonSeriesId?: string;
  metric?: string;
  reportedMetric?: string;
  difference?: number;
  timeChange?: number;
  milliseconds?: number;
  timingScope?: string;
  timingSource?: ComparisonMeasurement["timingSource"];
  timingStatistic?: string;
  timingContextId?: string;
  timingBaselineId?: string;
  hardware?: string;
  outcome?: string;
  baseline?: boolean;
}

function scienceIdentity(row: ComparisonMeasurement, archiveLabel?: string) {
  return JSON.stringify([row.implementationName ?? row.name, row.language, row.version,
    callableIdentity(row.symbol), row.comparisonProfile ?? archiveLabel, row.bindingRoute]);
}

export function projectPipelineRuns(
  cases: readonly PipelineRunCase[], scenarios: readonly ComparisonScenario[], category?: MethodCategory,
  canonical?: CanonicalReference,
): PipelineRunPoint[] {
  const nonReplayable = category === "nonreplayable_reference";
  const byId = new Map(scenarios.map(scenario => [scenario.id, scenario]));
  const points = cases.flatMap(run => {
    const scenario = byId.get(run.id);
    if (!scenario) return [];
    const archives = new Map<ComparisonMeasurement, ArchiveLink>();
    if (scenario.native) archives.set(scenario.native, { path: run.native });
    if (scenario.reference) archives.set(scenario.reference, { path: run.reference });
    function link(rows: ComparisonMeasurement[], links?: ArchiveLink[]) {
      const indexed = rows.filter(row => !row.archivePath);
      if (indexed.length === links?.length) indexed.forEach((row, i) => archives.set(row, links[i]!));
      for (const row of rows) if (row.archivePath) archives.set(row, { path: row.archivePath });
    }
    link(scenario.variants, run.variantArchives);
    link(scenario.libraries, run.libraryArchives);
    const reference = scenario.reference?.standaloneControl || nonReplayable || category === "original"
      ? undefined : scenario.reference;
    const baseline = canonical ? canonicalBaseline(scenario, true) : reference ?? scenario.native;
    return comparisonRows(scenario, nonReplayable || category === "original", true, canonical).flatMap(({ row, label, difference, comparator, outcome, role, canonicalEdge }) => {
      const archive = archives.get(row);
      if (!archive) return [];
      const local = scenario.hardware?.source === "local";
      const archived = row.timingSource === "archive";
      const hasLocalTiming = local && !archived && ["reference", "native", "library"].includes(role)
        && !row.primaryBinding && !row.standaloneControl;
      const hasTiming = archived || hasLocalTiming;
      const speed = hasLocalTiming ? pairedSpeed(row, baseline) : undefined;
      const identity = role === "reference" && canonical ? compactReference(canonical.measurement) : undefined;
      const archiveLabel = label === "Third-party" && !row.comparisonProfile
        ? archive.label?.replace(/\s+(?:SDK )?archive$/i, "").replace(" to ", " → ") : undefined;
      const implementation = identity ? [identity.library, identity.method].filter(Boolean).join(" · ")
        : label === "Native C++" ? "n4m"
          : archiveLabel ?? [shortName(row.name), row.comparisonProfile].filter(Boolean).join(" · ");
      const operand = canonicalEdge ? canonical?.measurement ?? comparator : comparator;
      const point: PipelineRunPoint = {
        archive: archive.path, scenario: run.id, dataset: run.label, implementation,
        implementationId: scienceIdentity(role === "reference" ? canonical?.measurement ?? row : row, archiveLabel),
        role: row.standaloneControl ? "Standalone control"
          : role === "reference" && category === "original" && !canonical ? "Scientific control"
          : label === "Native" ? "Methods SDK" : label,
        language: row.language,
        ...(row.version && { version: row.version }),
        ...(outcome && { outcome: outcome === "informational" && row.externalWarning ? "External warning" : outcome }),
        ...(row === baseline && { baseline: true }),
        // The canonical reference names its own edges. A recorded check names the comparator it was measured against.
        ...(comparator && { comparison: canonical && !canonicalEdge ? comparatorLabel(comparator)
          : shortName(canonical?.measurement.implementationName ?? comparator.name) }),
        ...(difference && Number.isFinite(difference.value) && {
          metric: difference.metric.replace(/ vs portable(?: SDK)?(?: \(binary32\))?$/, ""),
          reportedMetric: difference.metric,
          comparisonSeriesId: JSON.stringify([operand && scienceIdentity(operand),
            difference.metric, difference.tolerance, difference.acceptance]),
          difference: difference.value,
        }),
        ...(hasTiming && row.milliseconds !== undefined && { milliseconds: row.milliseconds }),
        ...(archived ? { timingScope: archivedTimingLabel(row), timingSource: "archive" as const }
          : hasTiming && row.timingScope && { timingScope: row.timingScope }),
        ...(hasTiming && row.statistic && { timingStatistic: row.statistic }),
        ...(hasTiming && row.milliseconds !== undefined && {
          timingContextId: JSON.stringify([archived ? run.id : scenario.hardware, row.timingScope, row.statistic]),
        }),
        ...(speed !== undefined && baseline && { timingBaselineId: scienceIdentity(baseline) }),
        ...(hasLocalTiming && scenario.hardware?.cpu && { hardware: scenario.hardware.cpu }),
        ...(speed !== undefined && Number.isFinite(1 / speed) && { timeChange: (1 / speed - 1) * 100 }),
      };
      return [point];
    });
  });
  return canonical ? points.sort((left, right) => compareImplementationRoles(left.role, right.role)) : points;
}

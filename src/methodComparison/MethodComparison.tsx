/**
 * Scientific method catalog (visual proposal 2). The primary landing is a
 * card grid grouped into accent-colored category sections, with search,
 * category navigation, evidence filters, sort and keyboard shortcuts
 * ("/" focuses search, Escape goes back / clears). Selecting a card opens the
 * exact comparison matrix for that method. Selection (method, scenario,
 * metric) stays controlled through props so the host can persist it in the
 * URL. Legacy selectors from the old explorer are kept as secondary class
 * names (`controls`, `search`, `cards`, `mcard`, `cat-section`, `ptable`, …)
 * and `data-dashboard` / `data-algo` / `data-scenario` attributes.
 */
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import type { ComparisonMetric, MethodComparisonProps } from "./types.js";
import {
  categoryAccents,
  countText,
  methodEvidence,
  metricTitles,
  type MethodEvidence,
} from "./evidence.js";
import { ParityLegend } from "./ParityGrid.js";
import { MethodCard } from "./MethodCard.js";
import { CatalogTotals } from "./CatalogTotals.js";
import { QuickView, ScenarioMatrix } from "./ScenarioMatrix.js";
import {
  hasComparisonFailure,
  hasImplementation,
  methodCategory,
  methodCategoryLabels,
  validationStatus,
} from "./validationDisplay.js";

const fallbackAccent = "#0d9488";

interface EvidenceFilter {
  id: string;
  label: string;
  test: (evidence: MethodEvidence) => boolean;
}

const evidenceFilters: readonly EvidenceFilter[] = [
  { id: "", label: "Any validation result", test: () => true },
  {
    id: "validated",
    label: "Validated for the tested settings",
    test: (e) => validationStatus(e) === "validated",
  },
  {
    id: "partial",
    label: "Partially validated (Native or n4a)",
    test: (e) => validationStatus(e) === "partial" || e.method.pipelineValidation?.status === "partial",
  },
  {
    id: "pending",
    label: "Validation pending",
    test: (e) => validationStatus(e) === "pending",
  },
  {
    id: "failed",
    label: "Validation failed",
    test: (e) => validationStatus(e) === "failed",
  },
  {
    id: "clean",
    label: "All available comparisons agree",
    test: (e) => e.evaluatedChecks > 0 && !hasComparisonFailure(e),
  },
  {
    id: "attention",
    label: "At least one comparison failed",
    test: hasComparisonFailure,
  },
  {
    id: "cross",
    label: "Has scientific or external warnings",
    test: (e) => e.externalWarnings > 0 || e.warnings.length > 0 || validationStatus(e) === "partial"
      || e.method.pipelineValidation?.status === "partial" || e.method.validation?.category === "nonreplayable_reference",
  },
  {
    id: "hasref",
    label: "Has an external reference",
    test: (e) => e.references.length > 0,
  },
  {
    id: "stochastic",
    label: "Tests with varying random seeds",
    test: (e) => e.warnings.length > 0,
  },
  {
    id: "missing",
    label: "Missing reference or native measurement",
    test: (e) => e.missingNative > 0 || e.missingReference > 0,
  },
  {
    id: "unchecked",
    label: "No comparisons recorded",
    test: (e) => e.recordedChecks === 0,
  },
];

const sortOptions: readonly { id: string; label: string }[] = [
  { id: "category", label: "Method name within each category" },
  { id: "references", label: "External reference first" },
  { id: "originals", label: "C++ reference first" },
  { id: "parity", label: "Parity status" },
  { id: "evidence", label: "Most tested comparisons" },
];

function compareFamilies(a: string, b: string): number {
  const isAom = (name: string) => /^(?:aom|aom_pop)$/i.test(name);
  return Number(isAom(a)) - Number(isAom(b)) || a.localeCompare(b);
}

export function MethodComparison({
  methods,
  selection,
  initialQuery = "",
  onSelect,
}: MethodComparisonProps) {
  const [query, setQuery] = useState(initialQuery);
  const [family, setFamily] = useState("");
  const [filter, setFilter] = useState("");
  const [methodType, setMethodType] = useState("");
  const [implementation, setImplementation] = useState("");
  const [sort, setSort] = useState("category");
  const [quick, setQuick] = useState<MethodEvidence | null>(null);
  const quickTrigger = useRef<HTMLButtonElement>(null);
  const control = useId();
  const rootRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const previousMethodRef = useRef(selection.method);

  const catalog = useMemo(() => methods.map(methodEvidence), [methods]);

  const families = useMemo(() => {
    const counts = new Map<string, number>();
    for (const method of methods)
      counts.set(method.family, (counts.get(method.family) ?? 0) + 1);
    return [...counts.keys()]
      .sort(compareFamilies)
      .map((name, index) => ({
        name,
        count: counts.get(name) ?? 0,
        accent:
          categoryAccents[index % categoryAccents.length] ?? fallbackAccent,
      }));
  }, [methods]);
  const accentByFamily = useMemo(
    () =>
      new Map(
        families.map((entry): [string, string] => [entry.name, entry.accent]),
      ),
    [families],
  );

  const methodStates = useMemo(() => {
    const count = { pass: 0, partial: 0, fail: 0, pending: 0 };
    for (const entry of catalog) {
      const status = validationStatus(entry);
      if (status === "failed") count.fail++;
      else if (status === "validated") count.pass++;
      else if (status === "partial") count.partial++;
      else count.pending++;
    }
    return count;
  }, [catalog]);

  const totals = useMemo(() => {
    let pass = 0;
    let fail = 0;
    let informational = 0;
    let externalWarnings = 0;
    let scenarios = 0;
    let warned = 0;
    for (const entry of catalog) {
      pass += entry.passedChecks;
      fail += entry.failedChecks;
      informational += entry.informationalChecks;
      externalWarnings += entry.externalWarnings;
      scenarios += entry.scenarioCount;
      if (entry.warnings.length > 0) warned += 1;
    }
    return { pass, fail, informational, externalWarnings, scenarios, warned };
  }, [catalog]);

  const filtered = useMemo(() => {
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const activeFilter = evidenceFilters.find((entry) => entry.id === filter);
    const byName = (a: MethodEvidence, b: MethodEvidence) =>
      a.method.name.localeCompare(b.method.name) ||
      a.method.id.localeCompare(b.method.id);
    const list = catalog.filter(
      (entry) =>
        (!family || entry.method.family === family) &&
        (!methodType ||
          (methodCategory(entry.method) ?? "unclassified") ===
            methodType) &&
        (!implementation || hasImplementation(entry, implementation)) &&
        (!activeFilter || activeFilter.test(entry)) &&
        terms.every((term) => entry.haystack.includes(term)),
    );
    const validationOrder = { failed: 0, partial: 1, pending: 2, validated: 3 };
    const byReference = (a: MethodEvidence, b: MethodEvidence) =>
      Number(b.references.length > 0) - Number(a.references.length > 0);
    const byPreference =
      sort === "references"
        ? byReference
        : sort === "originals"
          ? (a: MethodEvidence, b: MethodEvidence) => byReference(b, a)
          : sort === "parity"
            ? (a: MethodEvidence, b: MethodEvidence) =>
                validationOrder[validationStatus(a)] -
                validationOrder[validationStatus(b)]
            : sort === "evidence"
              ? (a: MethodEvidence, b: MethodEvidence) =>
                  b.evaluatedChecks - a.evaluatedChecks
              : byName;
    list.sort(
      (a, b) =>
        compareFamilies(a.method.family, b.method.family) ||
        byPreference(a, b) ||
        byName(a, b),
    );
    return list;
  }, [catalog, family, filter, methodType, implementation, query, sort]);

  const familyStats = useMemo(() => {
    const stats = new Map<
      string,
      { total: number; referenced: number; pass: number; evaluated: number }
    >();
    for (const entry of filtered) {
      const current = stats.get(entry.method.family) ?? {
        total: 0,
        referenced: 0,
        pass: 0,
        evaluated: 0,
      };
      current.total += 1;
      if (entry.references.length) current.referenced += 1;
      current.pass += entry.passedChecks;
      current.evaluated += entry.evaluatedChecks;
      stats.set(entry.method.family, current);
    }
    return stats;
  }, [filtered]);

  const sections = useMemo(() => {
    const buckets = new Map<string, MethodEvidence[]>();
    for (const entry of filtered) {
      const bucket = buckets.get(entry.method.family);
      if (bucket) bucket.push(entry);
      else buckets.set(entry.method.family, [entry]);
    }
    return [...buckets.entries()].map(([name, items]) => ({ name, items }));
  }, [filtered]);

  const selected = selection.method
    ? catalog.find((entry) => entry.method.id === selection.method)
    : undefined;

  const openMethod = (entry: MethodEvidence) => {
    onSelect({
      ...selection,
      method: entry.method.id,
      scenario: entry.method.scenarios[0]?.id ?? "",
    });
  };
  const closeDetail = () => {
    onSelect({ ...selection, method: "", scenario: "" });
  };
  const resetFilters = () => {
    setQuery("");
    setFamily("");
    setFilter("");
    setMethodType("");
    setImplementation("");
    setSort("category");
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (quick) return;
      const target = event.target as HTMLElement | null;
      const typing = !!target?.closest(
        'input, select, textarea, [contenteditable="true"]',
      );
      if (event.key === "Escape" && selection.method) {
        closeDetail();
        return;
      }
      if (event.key === "/" && !typing && !selection.method) {
        event.preventDefault();
        searchRef.current?.focus();
        return;
      }
      if (event.key === "Escape" && !selection.method && query) {
        setQuery("");
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  });

  useEffect(() => {
    const previous = previousMethodRef.current;
    if (previous === selection.method) return;
    previousMethodRef.current = selection.method;
    const root = rootRef.current;
    if (!root) return;
    if (selection.method) {
      root.querySelector<HTMLElement>(".n4mc-detail-title")?.focus();
    } else if (previous) {
      root
        .querySelector<HTMLElement>(
          `[data-algo="${CSS.escape(previous)}"] .n4mc-card-open`,
        )
        ?.focus();
    }
  }, [selection.method]);

  if (selection.method) {
    return (
      <section
        className="n4mc"
        aria-label="Method comparison catalog"
        ref={rootRef}
      >
        {selected ? (
          <ScenarioMatrix
            evidence={selected}
            metric={selection.metric}
            titleId={`${control}-title`}
            onMetric={(metric) => onSelect({ ...selection, metric })}
            onBack={closeDetail}
          />
        ) : (
          <div className="n4mc-empty empty">
            <h3>Unknown method</h3>
            <p>
              No method with id “{selection.method}” exists in this evidence
              set.
            </p>
            <button type="button" onClick={closeDetail}>
              ← All methods
            </button>
          </div>
        )}
      </section>
    );
  }

  return (
    <section
      className="n4mc"
      aria-label="Method comparison catalog"
      ref={rootRef}
    >
      <div className="n4mc-catalog-totals">
        <CatalogTotals title="Methods" detail={`${families.length} ${families.length === 1 ? "category" : "categories"} · release validation`} counts={[
          { label: "validated", value: methodStates.pass, tone: "pass" },
          { label: "partially validated", value: methodStates.partial, tone: "caveat" },
          { label: "failed", value: methodStates.fail, tone: "fail" },
          { label: "pending", value: methodStates.pending, tone: "pending" },
        ]} />
        <CatalogTotals title="Native checks" detail={`${countText(totals.scenarios, "executed scenario")}${totals.warned ? ` · ${countText(totals.warned, "method")} tested with varying random seeds` : ""}`} counts={[
          { label: "passed", value: totals.pass, tone: "pass" },
          { label: "failed", value: totals.fail, tone: "fail" },
          { label: totals.externalWarnings === 1 ? "external warning" : "external warnings", value: totals.externalWarnings, tone: "caveat" },
          ...(totals.informational > totals.externalWarnings
            ? [{ label: "informational results", value: totals.informational - totals.externalWarnings, tone: "info" as const,
                detail: "Supplementary measurements and controls outside the parity pass and fail totals." }]
            : []),
        ]} />
      </div>
      <div className="n4mc-filter-bar">
        <div className="n4mc-tools controls">
          <label className="n4mc-search search-wrap">
            Search
            <input
              ref={searchRef}
              type="search"
              className="search"
              data-dashboard="search"
              value={query}
              placeholder={`Search ${methods.length} methods — press /`}
              onChange={(event) => {
                setQuery(event.target.value);
              }}
            />
          </label>
          <label>
            Validation
            <select
              aria-label="Validation filter"
              data-dashboard="filterParity"
              value={filter}
              onChange={(event) => {
                setFilter(event.target.value);
              }}
            >
              {evidenceFilters.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Method type
            <select
              aria-label="Method type"
              value={methodType}
              onChange={(event) => {
                setMethodType(event.target.value);
              }}
            >
              <option value="">All method types</option>
              {Object.entries(methodCategoryLabels).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
              <option value="unclassified">Awaiting classification</option>
            </select>
          </label>
          <label>
            Implementation
            <select
              aria-label="Implementation"
              value={implementation}
              onChange={(event) => {
                setImplementation(event.target.value);
              }}
            >
              <option value="">All implementations</option>
              <option value="build">Native variants measured</option>
              <option value="binding">Language bindings measured</option>
              <option value="library">Additional libraries measured</option>
            </select>
          </label>
          <label>
            Sort by
            <select
              aria-label="Sort by"
              data-dashboard="sort"
              value={sort}
              onChange={(event) => {
                setSort(event.target.value);
              }}
            >
              {sortOptions.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Metric
            <select
              aria-label="Highlighted metric"
              data-dashboard="metric"
              value={selection.metric}
              onChange={(event) =>
                onSelect({
                  ...selection,
                  metric: event.target.value as ComparisonMetric,
                })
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
        <nav
          className="n4mc-cats"
          aria-label="Method categories"
          data-dashboard="filterCategory"
        >
          <button
            type="button"
            className="n4mc-cat"
            aria-pressed={family === ""}
            data-category=""
            onClick={() => {
              setFamily("");
            }}
          >
            All <span className="n4mc-cat-count">{methods.length}</span>
          </button>
          {families.map((entry) => (
            <button
              key={entry.name}
              type="button"
              className="n4mc-cat"
              aria-pressed={family === entry.name}
              data-category={entry.name}
              style={{ "--n4mc-accent": entry.accent } as CSSProperties}
              onClick={() => {
                setFamily(family === entry.name ? "" : entry.name);
              }}
            >
              <i className="n4mc-cat-dot" aria-hidden="true" />
              {entry.name}
              <span className="n4mc-cat-count">{entry.count}</span>
            </button>
          ))}
        </nav>
      </div>
      <ParityLegend />
      <p
        className="n4mc-result result-count"
        aria-live="polite"
        data-dashboard="resultCount"
      >
        {filtered.length > 0
          ? `${filtered.length} of ${methods.length} methods`
          : "No methods match the current filters"}
      </p>
      {filtered.length === 0 ? (
        <div className="n4mc-empty empty">
          <h3>No methods match</h3>
          <p>Try a shorter search term or reset the filters.</p>
          <button type="button" onClick={resetFilters}>
            Reset all filters
          </button>
        </div>
      ) : (
        <div className="n4mc-catalog" data-dashboard="methods">
          {sections.map((section) => {
            const accent = section.name
              ? (accentByFamily.get(section.name) ?? fallbackAccent)
              : fallbackAccent;
            const stats = section.name
              ? familyStats.get(section.name)
              : undefined;
            return (
              <section
                key={section.name || "results"}
                className="n4mc-section cat-section"
                style={{ "--n4mc-accent": accent } as CSSProperties}
              >
                {section.name && (
                  <div className="n4mc-section-head cat-head">
                    <i className="n4mc-cat-bar cat-bar" aria-hidden="true" />
                    <h3>{section.name}</h3>
                    <span className="n4mc-section-count cat-count">
                      {countText(section.items.length, "method")}
                    </span>
                    {stats && (
                      <span className="n4mc-section-pass">
                        {stats.referenced}/{stats.total} methods with external references
                        · {stats.pass}/{stats.evaluated} evaluated checks pass
                      </span>
                    )}
                  </div>
                )}
                <div className="n4mc-cards cards">
                  {section.items.map((entry) => (
                    <MethodCard
                      key={entry.method.id}
                      evidence={entry}
                      accent={
                        accentByFamily.get(entry.method.family) ??
                        fallbackAccent
                      }
                      onOpen={() => openMethod(entry)}
                      onPreview={(button) => {
                        quickTrigger.current = button;
                        setQuick(entry);
                      }}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
      {quick && (
        <QuickView
          evidence={quick}
          onClose={() => {
            setQuick(null);
            requestAnimationFrame(() =>
              quickTrigger.current?.focus({ preventScroll: true }),
            );
          }}
          onFull={() => {
            setQuick(null);
            onSelect({ ...selection, method: quick.method.id, scenario: "" });
          }}
        />
      )}
    </section>
  );
}

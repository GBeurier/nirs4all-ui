/**
 * Scientific method catalog (visual proposal 2). The primary landing is a
 * card grid grouped into accent-colored category sections, with search,
 * category navigation, evidence filters, sort, paging and keyboard shortcuts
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
import { MethodCard } from "./MethodCard.js";
import { QuickView, ScenarioMatrix } from "./ScenarioMatrix.js";

const pageSize = 48;
const fallbackAccent = "#0d9488";

interface EvidenceFilter {
  id: string;
  label: string;
  test: (evidence: MethodEvidence) => boolean;
}

const evidenceFilters: readonly EvidenceFilter[] = [
  { id: "", label: "All evidence states", test: () => true },
  {
    id: "clean",
    label: "All observed checks pass",
    test: (e) => e.evaluatedChecks > 0 && e.failedChecks === 0,
  },
  {
    id: "attention",
    label: "Has failed checks",
    test: (e) => e.failedChecks > 0,
  },
  {
    id: "cross",
    label: "Has informational comparisons",
    test: (e) => e.informationalChecks > 0,
  },
  {
    id: "hasref",
    label: "Has a reference identity",
    test: (e) => e.references.length > 0,
  },
  {
    id: "stochastic",
    label: "Stochastic or seed warnings",
    test: (e) => e.warnings.length > 0,
  },
  {
    id: "missing",
    label: "Missing expected measurements",
    test: (e) => e.missingNative > 0 || e.missingReference > 0,
  },
  {
    id: "unchecked",
    label: "No checks recorded",
    test: (e) => e.recordedChecks === 0,
  },
];

const sortOptions: readonly { id: string; label: string }[] = [
  { id: "category", label: "Category (catalog order)" },
  { id: "name", label: "Method name" },
  { id: "attention", label: "Failed checks first" },
  { id: "evidence", label: "Most evaluated checks" },
];

export function MethodComparison({
  methods,
  selection,
  onSelect,
}: MethodComparisonProps) {
  const [query, setQuery] = useState("");
  const [family, setFamily] = useState("");
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState("category");
  const [page, setPage] = useState(0);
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
      .sort((a, b) => a.localeCompare(b))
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
    const count = { pass: 0, fail: 0, pending: 0 };
    for (const entry of catalog) {
      if (entry.failedChecks) count.fail++;
      else if (entry.evaluatedChecks) count.pass++;
      else count.pending++;
    }
    return count;
  }, [catalog]);

  const totals = useMemo(() => {
    let evaluated = 0;
    let pass = 0;
    let fail = 0;
    let informational = 0;
    let scenarios = 0;
    let warned = 0;
    for (const entry of catalog) {
      evaluated += entry.evaluatedChecks;
      pass += entry.passedChecks;
      fail += entry.failedChecks;
      informational += entry.informationalChecks;
      scenarios += entry.scenarioCount;
      if (entry.warnings.length > 0) warned += 1;
    }
    return { evaluated, pass, fail, informational, scenarios, warned };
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
        (!activeFilter || activeFilter.test(entry)) &&
        terms.every((term) => entry.haystack.includes(term)),
    );
    if (sort === "name") list.sort(byName);
    else if (sort === "attention")
      list.sort((a, b) => b.failedChecks - a.failedChecks || byName(a, b));
    else if (sort === "evidence")
      list.sort(
        (a, b) => b.evaluatedChecks - a.evaluatedChecks || byName(a, b),
      );
    else
      list.sort(
        (a, b) =>
          a.method.family.localeCompare(b.method.family) || byName(a, b),
      );
    return list;
  }, [catalog, family, filter, query, sort]);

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

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const start = currentPage * pageSize;
  const visible = filtered.slice(start, start + pageSize);

  const grouped = sort === "category" && query.trim() === "";
  const sections = useMemo(() => {
    if (!grouped) return [{ name: "", items: visible }];
    const buckets = new Map<string, MethodEvidence[]>();
    for (const entry of visible) {
      const bucket = buckets.get(entry.method.family);
      if (bucket) bucket.push(entry);
      else buckets.set(entry.method.family, [entry]);
    }
    return [...buckets.entries()].map(([name, items]) => ({ name, items }));
  }, [grouped, visible]);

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
    const index = filtered.findIndex(
      (entry) => entry.method.id === selection.method,
    );
    if (index >= 0) setPage(Math.floor(index / pageSize));
    onSelect({ ...selection, method: "", scenario: "" });
  };
  const resetFilters = () => {
    setQuery("");
    setFamily("");
    setFilter("");
    setSort("category");
    setPage(0);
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
        setPage(0);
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

  const pagination = filtered.length > pageSize && (
    <nav aria-label="Catalog pages" className="n4mc-pages">
      <button
        type="button"
        disabled={currentPage === 0}
        onClick={() => setPage(currentPage - 1)}
      >
        ← Previous
      </button>
      <span>
        Page {currentPage + 1} of {pageCount}
      </span>
      <button
        type="button"
        disabled={start + pageSize >= filtered.length}
        onClick={() => setPage(currentPage + 1)}
      >
        Next →
      </button>
    </nav>
  );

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
            scenarioId={selection.scenario}
            metric={selection.metric}
            titleId={`${control}-title`}
            onScenario={(scenario) => onSelect({ ...selection, scenario })}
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
      <p className="n4mc-stats">
        <span>
          <b>{methods.length}</b> catalog entries
        </span>
        <span>
          <b>{families.length}</b> categories
        </span>
        <span>
          <b>{totals.scenarios}</b> scenarios
        </span>
        {totals.evaluated > 0 ? (
          <span>
            <b>
              {totals.pass}/{totals.evaluated}
            </b>{" "}
            evaluated checks pass
          </span>
        ) : (
          <span>no evaluated checks recorded</span>
        )}
        {totals.fail > 0 && (
          <span className="n4mc-fail-text">
            <b>{totals.fail}</b> failed
          </span>
        )}
        {totals.informational > 0 && (
          <span>
            <b>{totals.informational}</b> informational
          </span>
        )}
        {totals.warned > 0 && (
          <span className="n4mc-warn-text">
            ⚠ <b>{totals.warned}</b> methods with stochastic/seed warnings
          </span>
        )}
      </p>
      {methods.length > 0 && (
        <div className="n4mc-overview">
          <strong>Methods by observed checks</strong>
          <div className="n4mc-overview-chart" aria-hidden="true">
            {Object.entries(methodStates).map(
              ([state, count]) =>
                count > 0 && (
                  <i
                    key={state}
                    className={`is-${state}`}
                    style={{ flex: count }}
                  />
                ),
            )}
          </div>
          <div className="n4mc-overview-counts">
            <span className="is-pass">
              <b>{methodStates.pass}</b> observed checks pass
            </span>
            <span className="is-fail">
              <b>{methodStates.fail}</b> with failures
            </span>
            <span className="is-pending">
              <b>{methodStates.pending}</b> without evaluated checks
            </span>
          </div>
        </div>
      )}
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
              setPage(0);
            }}
          />
        </label>
        <label>
          Evidence
          <select
            aria-label="Evidence filter"
            data-dashboard="filterParity"
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value);
              setPage(0);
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
          Sort by
          <select
            aria-label="Sort by"
            data-dashboard="sort"
            value={sort}
            onChange={(event) => {
              setSort(event.target.value);
              setPage(0);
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
            setPage(0);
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
              setPage(0);
            }}
          >
            <i className="n4mc-cat-dot" aria-hidden="true" />
            {entry.name}
            <span className="n4mc-cat-count">{entry.count}</span>
          </button>
        ))}
      </nav>
      <p className="n4mc-basis-rule">
        Checks use the named reference for each scenario, or the native method
        when no comparable reference is available.
      </p>
      <div className="n4mc-page-tools">{pagination}</div>
      <p
        className="n4mc-result result-count"
        aria-live="polite"
        data-dashboard="resultCount"
      >
        {filtered.length > 0
          ? `${filtered.length} of ${methods.length} methods · showing ${start + 1}–${Math.min(
              start + pageSize,
              filtered.length,
            )}`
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
                      {stats && stats.total > section.items.length
                        ? `${section.items.length} of ${stats.total} on this page`
                        : countText(section.items.length, "method")}
                    </span>
                    {stats && (
                      <span className="n4mc-section-pass">
                        {stats.referenced}/{stats.total} methods with references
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
                      showFamily={!section.name}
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
      {pagination}
      {quick && (
        <QuickView
          evidence={quick}
          onClose={() => {
            setQuick(null);
            requestAnimationFrame(() =>
              quickTrigger.current?.focus({ preventScroll: true }),
            );
          }}
          onFull={(scenario) => {
            setQuick(null);
            onSelect({ ...selection, method: quick.method.id, scenario });
          }}
        />
      )}
    </section>
  );
}

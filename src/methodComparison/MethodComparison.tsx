import { Fragment, useId, useMemo, useState } from "react";
import type {
  ComparisonMeasurement,
  ComparisonMetric,
  ComparisonScenario,
  ComparisonValue,
  MethodComparisonProps,
} from "./types.js";

const pageSize = 20;
const number = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 5 });

function valueText(measure: ComparisonValue | undefined) {
  if (!measure) return "—";
  const { value, metric } = measure;
  return `${value !== 0 && Math.abs(value) < 0.001 ? value.toExponential(3) : number.format(value)} ${metric}`;
}

function timeText(measure?: ComparisonMeasurement) {
  return measure?.milliseconds == null
    ? "—"
    : `${number.format(measure.milliseconds)} ms`;
}

function measureText(
  method: ComparisonMeasurement | undefined,
  metric: ComparisonMetric,
) {
  if (metric === "time") return timeText(method);
  return valueText(metric === "delta" ? method?.referenceDelta : method?.score);
}

const metricTitles = {
  delta: "Δ to reference",
  time: "Wall time",
  score: "Score",
};

function DetailsTable({ scenario }: { scenario: ComparisonScenario }) {
  const groups = [
    {
      name: "Canonical reference",
      rows: scenario.reference ? [scenario.reference] : [],
    },
    {
      name: "Native implementation",
      rows: scenario.native ? [scenario.native] : [],
    },
    { name: "Other libraries", rows: scenario.libraries },
    { name: "Methods bindings & build variants", rows: scenario.variants },
  ];
  return (
    <div
      className="n4mc-scroll"
      role="region"
      aria-label="Implementation measurements"
      tabIndex={0}
    >
      <table className="n4mc-details">
        <caption>Implementation measurements · {scenario.label}</caption>
        <thead>
          <tr>
            {[
              "Implementation",
              "Language / version",
              "Δ to reference",
              "Δ to native",
              "Score",
              "Wall time",
              "Outcome",
            ].map((title) => (
              <th key={title} scope="col">
                {title}
              </th>
            ))}
          </tr>
        </thead>
        {groups.map((group) => (
          <tbody key={group.name}>
            <tr className="n4mc-group">
              <th scope="rowgroup" colSpan={7}>
                {group.name}
              </th>
            </tr>
            {group.rows.length === 0 && (
              <tr>
                <td colSpan={7}>No measurement recorded</td>
              </tr>
            )}
            {group.rows.map((row, i) => (
              <tr key={i}>
                <th scope="row">{row.name}</th>
                <td>
                  {row.language}
                  <small>{row.version ?? "Version unrecorded"}</small>
                </td>
                <td>
                  {valueText(row.referenceDelta)}
                  {row.referenceDelta?.tolerance != null && (
                    <small>Tol. {row.referenceDelta.tolerance}</small>
                  )}
                </td>
                <td>{valueText(row.nativeDelta)}</td>
                <td>{valueText(row.score)}</td>
                <td>
                  {timeText(row)}
                  <small>
                    {[
                      row.statistic,
                      row.samples == null ? "" : `n = ${row.samples}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </td>
                <td>
                  {row.status}
                  {row.note && <small>{row.note}</small>}
                </td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

export function MethodComparison({
  methods,
  selection,
  onSelect,
}: MethodComparisonProps) {
  const [query, setQuery] = useState("");
  const [family, setFamily] = useState("");
  const [order, setOrder] = useState("catalog");
  const [page, setPage] = useState(0);
  const control = useId();
  const families = useMemo(
    () => [...new Set(methods.map((m) => m.family))].sort(),
    [methods],
  );
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    const matches = methods.filter(
      (m) =>
        (!family || m.family === family) &&
        (!term || `${m.name} ${m.id} ${m.family}`.toLowerCase().includes(term)),
    );
    if (order === "az")
      matches.sort(
        (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
      );
    if (order === "measured")
      matches.sort(
        (a, b) =>
          b.scenarios.length - a.scenarios.length ||
          a.name.localeCompare(b.name),
      );
    return matches;
  }, [methods, family, query, order]);
  const selectedIndex = filtered.findIndex((m) => m.id === selection.method);
  const currentPage =
    selectedIndex >= 0
      ? Math.floor(selectedIndex / pageSize)
      : Math.min(page, Math.max(0, Math.ceil(filtered.length / pageSize) - 1));
  const start = currentPage * pageSize;
  const clearRow = () => onSelect({ ...selection, method: "", scenario: "" });
  const reset = () => {
    setPage(0);
    clearRow();
  };
  const turn = (next: number) => {
    setPage(next);
    clearRow();
  };
  return (
    <section className="n4mc" aria-label="Method comparison browser">
      <div className="n4mc-tools">
        <label className="n4mc-search">
          Find a method
          <input
            type="search"
            value={query}
            placeholder="Search by name or method ID"
            onChange={(event) => {
              setQuery(event.target.value);
              reset();
            }}
          />
        </label>
        <label>
          Family
          <select
            aria-label="Family"
            value={family}
            onChange={(event) => {
              setFamily(event.target.value);
              reset();
            }}
          >
            <option value="">All families</option>
            {families.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </label>
        <label>
          Show metric
          <select
            aria-label="Show metric"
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
        <label>
          Sort by
          <select
            aria-label="Sort by"
            value={order}
            onChange={(event) => {
              setOrder(event.target.value);
              reset();
            }}
          >
            <option value="catalog">Catalog order</option>
            <option value="az">Method name</option>
            <option value="measured">Scenario count</option>
          </select>
        </label>
      </div>
      <div className="n4mc-summary" aria-live="polite">
        <strong>{filtered.length} entries</strong>
        <span>
          {filtered.length
            ? `Showing ${start + 1}–${Math.min(start + pageSize, filtered.length)}`
            : "No results"}
        </span>
      </div>
      {filtered.length > 0 ? (
        <div
          className="n4mc-scroll"
          role="region"
          aria-label="Method list"
          tabIndex={0}
        >
          <table className="n4mc-list">
            <caption>
              Native methods with their reference, primary native build and
              available comparison records.
            </caption>
            <thead>
              <tr>
                {[
                  "Method",
                  "Canonical reference",
                  "Native build",
                  metricTitles[selection.metric],
                  "Other libraries",
                  "Bindings / variants",
                ].map((title) => (
                  <th scope="col" key={title}>
                    {title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.slice(start, start + pageSize).map((method, index) => {
                const open = method.id === selection.method;
                const s =
                  (open &&
                    method.scenarios.find(
                      (s) => s.id === selection.scenario,
                    )) ||
                  method.scenarios[0];
                const panel = `${control}-row-${index}`;
                return (
                  <Fragment key={method.id}>
                    <tr className={open ? "n4mc-open" : ""}>
                      <th scope="row">
                        <button
                          type="button"
                          className="n4mc-row-button"
                          aria-expanded={open}
                          aria-controls={open ? panel : undefined}
                          onClick={() => {
                            setPage(currentPage);
                            onSelect({
                              ...selection,
                              method: open ? "" : method.id,
                              scenario: open ? "" : (s?.id ?? ""),
                            });
                          }}
                        >
                          <span aria-hidden="true">{open ? "▾" : "▸"}</span>
                          {method.name}
                        </button>
                        <small>{method.family}</small>
                      </th>
                      <td>
                        {s?.reference?.name ?? "Unrecorded"}
                        {s?.reference?.milliseconds != null && (
                          <span className="n4mc-time">
                            {timeText(s.reference)}
                          </span>
                        )}
                        <small>
                          {[s?.reference?.language, s?.reference?.version]
                            .filter(Boolean)
                            .join(" · ")}
                        </small>
                      </td>
                      <td>
                        {s?.native?.name ?? "Unrecorded"}
                        {s?.native?.milliseconds != null && (
                          <span className="n4mc-time">
                            {timeText(s.native)}
                          </span>
                        )}
                        <small>{s?.label}</small>
                      </td>
                      <td className="n4mc-value">
                        {measureText(s?.native, selection.metric)}
                      </td>
                      <td>{s?.libraries.length ?? "—"}</td>
                      <td>{s?.variants.length ?? "—"}</td>
                    </tr>
                    {open && (
                      <tr>
                        <td colSpan={6} className="n4mc-expanded">
                          <div id={panel}>
                            <div className="n4mc-detailbar">
                              <div>
                                <strong>{method.name}</strong>
                                <small>{method.id}</small>
                              </div>
                              {s && (
                                <label>
                                  Scenario
                                  <select
                                    aria-label="Scenario"
                                    value={s.id}
                                    onChange={(event) =>
                                      onSelect({
                                        ...selection,
                                        scenario: event.target.value,
                                      })
                                    }
                                  >
                                    {method.scenarios.map((item) => (
                                      <option key={item.id} value={item.id}>
                                        {item.label}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                              )}
                              {method.documentation && (
                                <a href={method.documentation}>
                                  Method documentation ↗
                                </a>
                              )}
                            </div>
                            {method.evidenceNote && (
                              <p>{method.evidenceNote}</p>
                            )}
                            {s ? (
                              <DetailsTable scenario={s} />
                            ) : (
                              <p>
                                No scenario was measured for this method in this
                                evidence set.
                              </p>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p>Try a different search or family.</p>
      )}
      {filtered.length > pageSize && (
        <nav aria-label="Method list pages" className="n4mc-pages">
          <button
            disabled={currentPage === 0}
            onClick={() => turn(currentPage - 1)}
          >
            ← Previous
          </button>
          <span>
            Page {currentPage + 1} of {Math.ceil(filtered.length / pageSize)}
          </span>
          <button
            disabled={start + pageSize >= filtered.length}
            onClick={() => turn(currentPage + 1)}
          >
            Next →
          </button>
        </nav>
      )}
    </section>
  );
}

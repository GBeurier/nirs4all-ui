import {
  languageIcons,
  shortName,
  signedMilliseconds,
  timingGap,
} from "./measurementDisplay.js";
/** Static scientific table for documentation hosts. All measures and checks come from the owner. */
import {
  comparatorRows,
  comparisonBasis,
  implementationType,
  roleTitles,
} from "./evidence.js";
import type {
  ComparisonMeasurement,
  ComparisonMetric,
  ComparisonScenario,
  ComparisonValue,
} from "./types.js";

const outcomes = {
  pass: ["✓", "Pass"],
  fail: ["×", "Fail"],
  informational: ["≈", "Info"],
  unavailable: ["–", "Unavailable"],
} as const;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function number(value: number): string {
  if (value === 0) return "0";
  const [mantissa, exponent] = value.toPrecision(5).split("e");
  const significant = String(Number(mantissa));
  return exponent
    ? `${significant}<span class="n4-ledger-exp">×10<sup>${Number(exponent).toString().replace("-", "−")}</sup></span>`
    : significant;
}

type MetricKey = "referenceDelta" | "nativeDelta" | "score";

function measured(
  value: ComparisonValue | undefined,
  common: string | undefined,
): string {
  if (!value)
    return '<span class="n4-ledger-empty" aria-label="Not recorded">—</span>';
  const rule =
    value.tolerance === undefined
      ? ""
      : ` · threshold ${value.acceptance === "minimum" ? "≥" : "≤"} ${value.tolerance}`;
  return (
    `<span title="${escapeHtml(value.value + " " + value.metric + rule)}">${number(value.value)}</span>` +
    (common ? "" : `<small>${escapeHtml(value.metric)}</small>`)
  );
}

function commonMetric(
  rows: ComparisonMeasurement[],
  field: MetricKey,
): string | undefined {
  const values = new Set(
    rows.flatMap((row) => (row[field] ? [row[field].metric] : [])),
  );
  return values.size === 1 ? [...values][0] : undefined;
}

function result(
  row: ComparisonMeasurement,
  outcome: ComparisonMeasurement["referenceCheck"],
  baseline: boolean,
): string {
  const [glyph, caption] = baseline
    ? ["◆", "Reference"]
    : outcome
      ? outcomes[outcome]
      : ["·", row.status.split(" · ")[0] || "Unrecorded"];
  const description = [row.status, row.note].filter(Boolean).join(" · ");
  return `<details class="n4-ledger-result"><summary aria-label="${escapeHtml(caption)}" title="${escapeHtml(description)}" class="n4-ledger-badge is-${outcome ?? "neutral"}"><span aria-hidden="true">${glyph}</span> <span class="n4-ledger-outcome-label">${escapeHtml(caption)}</span></summary><div>${escapeHtml(description)}</div></details>`;
}

type TableMode = "documentation" | "detail" | "quick";

export function renderDocumentationTable(
  scenario: ComparisonScenario,
  mode: TableMode = "documentation",
  metric: ComparisonMetric = "delta",
): string {
  const rows = comparatorRows(scenario);
  if (!rows.length) return "";
  const records = rows.map((row) => row.measurement);
  const basis = comparisonBasis(scenario);
  const fields: MetricKey[] = ["score"];
  if (basis) fields.push(basis.field);
  const titles = {
    score: "Score",
    referenceDelta: "Difference",
    nativeDelta: "Difference",
  };
  const labels = fields.map((field) => titles[field]);
  const maxTime = Math.max(0, ...records.map((row) => row.milliseconds ?? 0));
  const common = fields.map((key) => commonMetric(records, key));
  const focusField =
    metric === "score"
      ? "score"
      : metric === "delta"
        ? basis?.field
        : undefined;
  const headings = labels
    .map(
      (label, i) =>
        `<th scope="col" class="n4-ledger-number-heading${fields[i] === focusField ? " is-highlighted" : ""}" title="${fields[i] === "score" ? "Score" : escapeHtml("Difference from " + basis?.row.name)}">${label}</th>`,
    )
    .join("");
  const showTimingGap =
    !!basis &&
    records.some(
      (row) => row !== basis.row && timingGap(row, basis.row) !== undefined,
    );
  const body = rows
    .map(({ role, measurement: row }) => {
      const name = escapeHtml(row.name),
        lang = escapeHtml(row.language);
      const icon = languageIcons[row.language.toLowerCase()];
      const mark = icon
        ? `<i class="n4-lang lang-${icon}" aria-hidden="true"></i>`
        : '<span aria-hidden="true">◇</span>';
      const info = [lang, row.version && escapeHtml(row.version)]
        .filter(Boolean)
        .join(" · ");
      const roleLabel =
        role === "variant"
          ? implementationType(row) === "build"
            ? "Native variant"
            : "Binding"
          : role === "library"
            ? "Third-party"
            : roleTitles[role];
      const roleText = `<span class="n4-ledger-role">${roleLabel}</span>`;
      const width =
        maxTime && row.milliseconds != null
          ? Math.max(0, Math.min(100, (100 * row.milliseconds) / maxTime))
          : 0;
      const bar =
        row.milliseconds == null || !maxTime
          ? ""
          : `<span class="n4-ledger-bar" aria-hidden="true"><i style="width:${width.toFixed(3)}%"></i></span>`;
      const values = fields
        .map(
          (field, i) =>
            `<td class="n4-ledger-num${field === focusField ? " is-highlighted" : ""}">${measured(row[field], common[i])}</td>`,
        )
        .join("");
      const timing =
        row.milliseconds == null
          ? '<span class="n4-ledger-empty">—</span>'
          : `${number(row.milliseconds)} ms`;
      const stat = [row.statistic, row.samples != null && `n = ${row.samples}`]
        .filter(Boolean)
        .join(" · ");
      const outcome = basis && row !== basis.row ? row[basis.gate] : undefined;
      const gap =
        basis && row !== basis.row ? timingGap(row, basis.row) : undefined;
      const gapCell = showTimingGap
        ? `<td class="n4-ledger-num">${gap == null ? "—" : `<span title="${gap} ms">${signedMilliseconds(gap)}</span>`}</td>`
        : "";
      return `<tr data-implementation="${name}" class="n4mc-row-${role} role-${role}${outcome === "fail" ? " has-failure" : ""}"><th scope="row">
      <span class="n4-ledger-id" title="${escapeHtml([row.name, row.note].filter(Boolean).join(" · "))}"><span class="n4-ledger-icon">${mark}</span><span><b>${escapeHtml(shortName(row.name))}</b><small>${info}<span class="n4-ledger-mobile-role"> · ${roleLabel}</span></small></span></span></th>
      <td>${roleText}</td>${values}
      <td class="n4-ledger-num${metric === "time" ? " is-highlighted" : ""}"><span class="n4mc-ms" title="${escapeHtml(stat)}">${timing}</span>${bar}${stat ? `<small>${escapeHtml(stat)}</small>` : ""}</td>${gapCell}<td>${result(row, outcome, row === basis?.row)}</td></tr>`;
    })
    .join("");
  const key = common.flatMap((metric, i) =>
    metric ? [`<span><b>${labels[i]}</b> ${escapeHtml(metric)}</span>`] : [],
  );
  return `<div class="n4-ledger n4-ledger-${mode} focus-${metric}"><div class="n4-ledger-caption"><strong>${escapeHtml(scenario.label)}</strong><span>${rows.length} rows</span></div>
    <div class="n4-ledger-basis">${
      basis
        ? `<strong>${basis.gate === "nativeCheck" ? "Native baseline" : "Reference"}</strong> · ${escapeHtml(basis.row.name)} <span>${escapeHtml([basis.row.language, basis.row.version].filter(Boolean).join(" · "))}</span>`
        : "Comparison basis unavailable"
    }${scenario.basisNote ? `<small>${escapeHtml(scenario.basisNote)}</small>` : ""}</div>
    <div class="n4-ledger-scroll" role="region" aria-label="Implementation measurements" tabindex="0"><table aria-label="Implementation measurements for ${escapeHtml(scenario.label)}"><thead><tr><th scope="col">Implementation</th><th scope="col">Role</th>${headings}<th scope="col" class="n4-ledger-number-heading" title="Recorded wall time. Bars use the largest measured time in this scenario.">Wall time</th>${showTimingGap ? '<th scope="col" class="n4-ledger-number-heading" title="Implementation wall time minus reference wall time.">Time gap</th>' : ""}<th scope="col">Outcome</th></tr></thead><tbody>${body}</tbody></table></div>
    ${key.length ? `<div class="n4-ledger-key">${key.join("")}</div>` : ""}</div>${thirdPartyMatrix(scenario, mode === "detail")}`;
}

function thirdPartyMatrix(
  scenario: ComparisonScenario,
  expanded: boolean,
): string {
  const pairs = scenario.thirdPartyPairs ?? [];
  if (!pairs.length) return "";
  const libraries = [
    ...new Set(pairs.flatMap((pair) => [pair.left, pair.right])),
  ];
  const identities = new Map(
    [scenario.reference, ...scenario.libraries].flatMap((row) =>
      row ? [[row.name, row] as const] : [],
    ),
  );
  function identity(name: string): string {
    const row = identities.get(name);
    const icon = row && languageIcons[row.language.toLowerCase()];
    const mark = icon
      ? `<i class="n4-lang lang-${icon}" aria-hidden="true"></i>`
      : "";
    const label = [name, row?.language, row?.version]
      .filter(Boolean)
      .join(" · ");
    return `<span class="n4-pair-identity" title="${escapeHtml(label)}">${mark}${escapeHtml(shortName(name))}</span>`;
  }
  const headings = libraries
    .map((name) => `<th scope="col">${identity(name)}</th>`)
    .join("");
  const rows = libraries
    .map((name) => {
      const cells = libraries
        .map((other) => {
          const pair = pairs.find(
            (edge) => edge.left === name && edge.right === other,
          );
          return `<td class="n4-ledger-num">${name === other ? "·" : measured(pair?.difference, undefined)}</td>`;
        })
        .join("");
      return `<tr><th scope="row">${identity(name)}</th>${cells}</tr>`;
    })
    .join("");
  return `<details class="n4-ledger n4-third-party"${expanded ? " open" : ""}><summary>Compare third-party implementations · ${libraries.length}</summary>
    <p>Each row is compared with the column. These output differences are diagnostic.</p>
    <div class="n4-ledger-scroll" role="region" aria-label="Third-party comparison matrix" tabindex="0">
      <table aria-label="Third-party comparison matrix"><thead><tr><th scope="col">Implementation</th>${headings}</tr></thead><tbody>${rows}</tbody></table>
    </div></details>`;
}

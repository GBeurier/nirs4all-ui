/** Static scientific table for documentation hosts. All measures and checks come from the owner. */
import { comparatorRows, roleTitles } from "./evidence.js";
import type {
  ComparisonMeasurement,
  ComparisonMetric,
  ComparisonScenario,
  ComparisonValue,
} from "./types.js";

const languageIcons: Record<string, string> = {
  "c++": "cplusplus",
  cxx: "cplusplus",
  cpp: "cplusplus",
  python: "python",
  r: "r",
  rust: "rust",
  js: "javascript",
  javascript: "javascript",
  "js/wasm": "wasm",
  octave: "octave",
  matlab: "matlab",
};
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

function result(row: ComparisonMeasurement): string {
  const recorded = [row.referenceCheck, row.nativeCheck];
  const outcome = recorded.includes("fail")
    ? "fail"
    : recorded.includes("unavailable")
      ? "unavailable"
      : recorded.includes("informational")
        ? "informational"
        : recorded.includes("pass")
          ? "pass"
          : undefined;
  const [glyph, caption] = outcome
    ? outcomes[outcome]
    : ["·", row.status.split(" · ")[0] || "Unrecorded"];
  const description = [
    row.status,
    row.referenceCheck && "Vs reference: " + row.referenceCheck,
    row.nativeCheck && "Vs native: " + row.nativeCheck,
    row.note,
  ]
    .filter(Boolean)
    .join(" · ");
  return `<details class="n4-ledger-result"><summary aria-label="${escapeHtml(caption)}" title="${escapeHtml(description)}" class="n4-ledger-badge is-${outcome ?? "neutral"}"><span aria-hidden="true">${glyph}</span> <span class="n4-ledger-outcome-label">${escapeHtml(caption)}</span></summary><div>${escapeHtml(description)}</div></details>`;
}

type TableMode = "documentation" | "detail" | "quick";

function shortName(name: string): string {
  const aliases: Record<string, string> = {
    "Portable libn4m (variant timing run)": "Portable (timing run)",
    "BLAS + OpenMP libn4m": "BLAS + OpenMP",
    "OpenMP libn4m": "OpenMP",
    "BLAS libn4m": "BLAS",
    "@nirs4all/methods": "n4m (WASM)",
  };
  return (
    aliases[name] ?? (/^[\w.]+::\w+$/.test(name) ? name.split("::")[1]! : name)
  );
}

export function renderDocumentationTable(
  scenario: ComparisonScenario,
  mode: TableMode = "documentation",
  metric: ComparisonMetric = "delta",
): string {
  const rows = comparatorRows(scenario);
  if (!rows.length) return "";
  const records = rows.map((row) => row.measurement);
  const fields: MetricKey[] =
    mode === "documentation"
      ? ["score", "referenceDelta", "nativeDelta"]
      : mode === "quick"
        ? ["referenceDelta"]
        : metric === "score"
          ? ["score", "referenceDelta", "nativeDelta"]
          : ["referenceDelta", "nativeDelta"];
  const titles = {
    score: "Score",
    referenceDelta: "Δ reference",
    nativeDelta: "Δ native",
  };
  const labels = fields.map((field) => titles[field]);
  const maxTime = Math.max(0, ...records.map((row) => row.milliseconds ?? 0));
  const common = fields.map((key) => commonMetric(records, key));
  const headings = labels
    .map(
      (label, i) =>
        `<th scope="col" class="n4-ledger-number-heading" title="${{ score: "Score", referenceDelta: "Difference to reference", nativeDelta: "Difference to native" }[fields[i]!]}">${label}</th>`,
    )
    .join("");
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
          ? row.language.toLowerCase() === "c++"
            ? "Build"
            : "Binding"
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
            `<td class="n4-ledger-num">${measured(row[field], common[i])}</td>`,
        )
        .join("");
      const timing =
        row.milliseconds == null
          ? '<span class="n4-ledger-empty">—</span>'
          : `${number(row.milliseconds)} ms`;
      const stat = [row.statistic, row.samples != null && `n = ${row.samples}`]
        .filter(Boolean)
        .join(" · ");
      return `<tr data-implementation="${name}" class="n4mc-row-${role} role-${role}${row.referenceCheck === "fail" || row.nativeCheck === "fail" ? " has-failure" : ""}"><th scope="row">
      <span class="n4-ledger-id" title="${escapeHtml([row.name, row.note].filter(Boolean).join(" · "))}"><span class="n4-ledger-icon">${mark}</span><span><b>${escapeHtml(shortName(row.name))}</b><small>${info}<span class="n4-ledger-mobile-role"> · ${roleLabel}</span></small></span></span></th>
      <td>${roleText}</td>${values}
      <td class="n4-ledger-num"><span class="n4mc-ms" title="${escapeHtml(stat)}">${timing}</span>${bar}${stat && mode === "documentation" ? `<small>${escapeHtml(stat)}</small>` : ""}</td><td>${result(row)}</td></tr>`;
    })
    .join("");
  const key = common.flatMap((metric, i) =>
    metric ? [`<span><b>${labels[i]}</b> ${escapeHtml(metric)}</span>`] : [],
  );
  return `<div class="n4-ledger n4-ledger-${mode} focus-${metric}"><div class="n4-ledger-caption"><strong>${escapeHtml(scenario.label)}</strong><span>${rows.length} rows</span></div>
    <div class="n4-ledger-scroll" role="region" aria-label="Implementation measurements" tabindex="0"><table aria-label="Implementation measurements for ${escapeHtml(scenario.label)}"><thead><tr><th scope="col">Implementation</th><th scope="col">Role</th>${headings}<th scope="col" class="n4-ledger-number-heading" title="Recorded wall time. Bars use the largest measured time in this scenario.">Wall time</th><th scope="col">Outcome</th></tr></thead><tbody>${body}</tbody></table></div>
    ${key.length ? `<div class="n4-ledger-key">${key.join("")}</div>` : ""}</div>`;
}

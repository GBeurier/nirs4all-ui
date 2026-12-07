import type { CSSProperties } from "react";

interface Count {
  label: string;
  value: number;
  tone: "pass" | "fail" | "pending" | "caveat" | "info";
  detail?: string;
}

const color = {
  pass: "#179683",
  fail: "#cf596b",
  pending: "#b3c5d2",
  caveat: "#d89b42",
  info: "#788e9d",
};

export function CatalogTotals({ title, counts, detail }: { title: string; counts: Count[]; detail: string }) {
  const total = counts.reduce((sum, item) => sum + item.value, 0);
  let offset = 0;
  const stops = counts.filter(item => item.value > 0).map(item => {
    const from = offset;
    offset += 100 * item.value / total;
    return `${color[item.tone]} ${from}% ${offset}%`;
  });
  const style = { "--catalog-ring": total ? `conic-gradient(${stops.join(", ")})` : "#e5edf1" } as CSSProperties;
  return <section className="n4mc-total-card" aria-label={title}>
    <div className="n4mc-total-ring" style={style} aria-hidden="true"><b>{total.toLocaleString("en-US")}</b></div>
    <div>
      <h2>{title} <span className="n4mc-sr">· {total}</span></h2>
      <ul>{counts.map(item => <li key={item.label} className={`is-${item.tone}`} title={item.detail}><b>{item.value.toLocaleString("en-US")}</b> {item.label}</li>)}</ul>
      <small>{detail}</small>
    </div>
  </section>;
}

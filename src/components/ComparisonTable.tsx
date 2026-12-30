import type { ReactNode } from "react";

export interface ComparisonTableItem {
  id: string;
  header: ReactNode;
}

export interface ComparisonTableCell {
  content: ReactNode;
  /** Non-negative quantity in the same unit across this row. */
  amount?: number | null;
}

export interface ComparisonTableSection {
  id: string;
  title: string;
  rows: readonly {
    id: string;
    label: ReactNode;
    cells: Readonly<Record<string, ComparisonTableCell>>;
  }[];
}

export interface ComparisonTableProps {
  caption: string;
  corner: ReactNode;
  items: readonly ComparisonTableItem[];
  sections: readonly ComparisonTableSection[];
  className?: string;
}

/** Host-defined properties and controls, with bars scaled within each property only. */
export function ComparisonTable({ items, sections, caption, corner, className }: ComparisonTableProps) {
  return (
    <div role="region" aria-label={caption} className={className} tabIndex={0}>
      <table aria-label={caption}>
        <thead>
          <tr>
            <th scope="col">{corner}</th>
            {items.map(item => <th key={item.id} scope="col">{item.header}</th>)}
          </tr>
        </thead>
        {sections.filter(section => section.rows.length).map(section => (
          <tbody key={section.id}>
            <tr><th scope="rowgroup" colSpan={items.length + 1}>{section.title}</th></tr>
            {section.rows.map(row => {
              const values = items.map(item => row.cells[item.id]?.amount);
              const max = Math.max(0, ...values.map(v => v != null && Number.isFinite(v) ? v : 0));
              return (
                <tr key={row.id}>
                  <th scope="row">{row.label}</th>
                  {items.map(({ id }, index) => {
                    const value = values[index];
                    return (
                      <td key={id}>
                        {row.cells[id]?.content ?? "—"}
                        {value != null && value >= 0 && Number.isFinite(value) && max > 0 && (
                          <span className="n4-comparison-track" aria-hidden="true">
                            <span style={{ width: (100 * value / max) + "%" }} />
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
    </div>
  );
}

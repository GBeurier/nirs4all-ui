import {
  comparatorRows,
  comparisonBasis,
  tallyText,
  type CheckOutcome,
  type MethodEvidence,
} from "./evidence.js";
import { shortName } from "./measurementDisplay.js";
import type { ComparisonMethod } from "./types.js";

type Mark = CheckOutcome | "unchecked";
const markOrder: readonly Mark[] = [
  "fail",
  "unavailable",
  "informational",
  "unchecked",
  "pass",
];

function passesByImplementation(method: ComparisonMethod) {
  const groups = new Map<
    string,
    { name: string; counts: Record<Mark, number> }
  >();
  for (const scenario of method.scenarios) {
    const basis = comparisonBasis(scenario);
    if (!basis) continue;
    for (const { role, measurement } of comparatorRows(scenario)) {
      if (measurement === basis.row) continue;
      const key = [
        role,
        measurement.name,
        measurement.language,
        measurement.version,
      ].join("|");
      const group = groups.get(key) ?? {
        name: shortName(measurement.name),
        counts: {
          fail: 0,
          pass: 0,
          informational: 0,
          unavailable: 0,
          unchecked: 0,
        },
      };
      group.counts[measurement[basis.gate] ?? "unchecked"] += 1;
      groups.set(key, group);
    }
  }
  return groups;
}

export function ComparisonBarcode({ evidence }: { evidence: MethodEvidence }) {
  const tally = evidence.activeTally;
  const marks = [...passesByImplementation(evidence.method)];
  if (!marks.length)
    return (
      <p className="n4mc-card-checks n4mc-missing">No comparisons recorded</p>
    );
  return (
    <div className="n4mc-card-checks">
      <div className="n4mc-barcode" aria-hidden="true">
        {marks.map(([key, { name, counts }]) => {
          const worst = markOrder.find((status) => counts[status] > 0);
          const description = markOrder
            .filter((status) => counts[status] > 0)
            .map((status) => `${counts[status]} ${status}`)
            .join(", ");
          return (
            <i
              key={key}
              className={`is-${worst}`}
              title={`${name} · ${description}`}
            />
          );
        })}
      </div>
      <div className="n4mc-barcode-summary" title={tallyText(tally)}>
        {tally.evaluated ? (
          <span>
            <b>
              {tally.pass}/{tally.evaluated}
            </b>{" "}
            pass
          </span>
        ) : (
          <span>No evaluated checks</span>
        )}
        {tally.fail > 0 && (
          <span className="n4mc-fail-text">{tally.fail} failed</span>
        )}
        {tally.informational + tally.unavailable + tally.unobserved > 0 && (
          <span>
            {tally.informational + tally.unavailable + tally.unobserved}{" "}
            incomplete or diagnostic
          </span>
        )}
      </div>
    </div>
  );
}

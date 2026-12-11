import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import {
  chartLanes, chartRows, differenceScale, groupClose, placeMarks, ratioScale,
  type ChartLane, type ChartRow, type DisplayMark, type MethodRunClock, type MethodRunMark, type MethodRunMode,
  type MethodRunOutcome, type MethodRunPanel, type MethodRunSeries, type PlacedMark, type Scale,
} from "./methodRunChart.js";

export type {
  MethodRunClock, MethodRunMark, MethodRunMode, MethodRunOutcome, MethodRunPanel, MethodRunSeries,
} from "./methodRunChart.js";

export interface MethodRunChartProps {
  series: readonly MethodRunSeries[];
  modes: readonly MethodRunMode[];
  marks: readonly MethodRunMark[];
  clocks?: readonly MethodRunClock[];
  /** Name of the comparator of every value, such as "portable C++". */
  baselineLabel: string;
  /** Metric of the difference marks. Values of different metrics are never charted together. */
  differenceLabel?: string;
  /** Host statements about coverage and clocks, shown above the chart. */
  context?: readonly string[];
  /** Host ids of the selected comparisons. */
  selected?: readonly string[];
  onSelect?: (ids: string[]) => void;
  /** Layout width before the chart is measured, for server rendering. */
  initialWidth?: number;
}

const OUTCOMES: Record<MethodRunOutcome, string> = {
  pass: "Pass", warning: "Warning", fail: "Fail", measured: "Outside parity scope",
};
const PANELS: Record<MethodRunPanel, string> = { difference: "Difference", time: "Time" };
const LANE = 28;
const MAX_LISTED = 8;

function exact(value: number) {
  if (value === 0) return "0";
  const magnitude = Math.abs(value);
  return magnitude < 1e-3 || magnitude >= 1e5 ? value.toExponential(4).replace(/\.?0+e/, "e").replace("e+", "e")
    : String(Number(value.toPrecision(6)));
}
const ratio = (value: number) => `${Number(value.toPrecision(3))}×`;
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

function listed(values: string[]) {
  const unique = [...new Set(values)];
  if (unique.length <= 3) return unique.join(", ");
  return `${unique.slice(0, 3).join(", ")} and ${unique.length - 3} more`;
}

function rowName(row: ChartRow) {
  return [row.label, row.detail, row.group && !row.group.expanded ? `${row.group.size} ${row.group.unit}` : undefined].filter(Boolean).join(" · ");
}

function valueText(mark: DisplayMark, clocks: Map<string, MethodRunClock>, baselineLabel: string) {
  const outcome = mark.outcome ? `, ${OUTCOMES[mark.outcome].toLowerCase()}` : "";
  if (mark.panel === "difference") {
    return mark.range ? `differences from ${exact(mark.low)} to ${exact(mark.high)}${outcome}, close values grouped`
      : `difference ${exact(mark.low)}${outcome}`;
  }
  const clock = mark.clock ? clocks.get(mark.clock)?.label : undefined;
  const value = mark.range ? `from ${ratio(mark.low)} to ${ratio(mark.high)}` : ratio(mark.low);
  return `${value} the ${baselineLabel} time${clock ? `, ${clock}` : ""}${mark.range ? ", close values grouped" : ""}`;
}

function Glyph({ mark, radius, clockIndex, span = 0 }: { mark: DisplayMark; radius: number; clockIndex: number; span?: number }) {
  const count = mark.members.length;
  if (mark.range) {
    const width = span + radius * 2;
    return <svg width={width + 4} height={radius * 2 + 4} viewBox={`0 0 ${width + 4} ${radius * 2 + 4}`} aria-hidden="true" focusable="false">
      <rect className="is-range" x={2} y={2} width={width} height={radius * 2} rx={radius} />
      <text x={(width + 4) / 2} y={radius + 2} dy="0.35em" textAnchor="middle" className={count > 99 ? "is-small" : undefined}>{count}</text>
    </svg>;
  }
  const size = radius * 2 + 4;
  const c = size / 2;
  const r = radius;
  const shape = mark.panel === "difference"
    ? mark.outcome === "warning" ? "triangle" : mark.outcome === "fail" ? "diamond" : mark.outcome === "measured" ? "ring" : "circle"
    : (["circle", "square", "hollow-square", "diamond"] as const)[clockIndex % 4];
  let body: ReactNode;
  if (shape === "triangle") body = <path d={`M${c},${c - r * 1.15}L${c + r * 1.1},${c + r * 0.85}H${c - r * 1.1}Z`} />;
  else if (shape === "diamond") body = <path d={`M${c},${c - r * 1.2}L${c + r * 1.2},${c}L${c},${c + r * 1.2}L${c - r * 1.2},${c}Z`} />;
  else if (shape === "square") body = <rect x={c - r * 0.9} y={c - r * 0.9} width={r * 1.8} height={r * 1.8} rx={1.5} />;
  else if (shape === "hollow-square") body = <rect className="is-hollow" x={c - r * 0.85} y={c - r * 0.85} width={r * 1.7} height={r * 1.7} rx={1.5} />;
  else if (shape === "ring") body = <circle className="is-hollow" cx={c} cy={c} r={r - 0.75} />;
  else body = <circle cx={c} cy={c} r={r} />;
  return <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" focusable="false">
    {body}
    {count > 1 && <text x={c} y={c} dy="0.35em" textAnchor="middle" className={count > 99 ? "is-small" : undefined}>{count}</text>}
  </svg>;
}

interface Hint {
  key: string;
  left: number;
  top: number;
  pinned: boolean;
}

export function MethodRunChart({
  series, modes, marks, clocks = [], baselineLabel, differenceLabel, context = [], selected = [], onSelect, initialWidth = 960,
}: MethodRunChartProps) {
  const heading = useId();
  const tipId = useId();
  const root = useRef<HTMLElement>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const [width, setWidth] = useState(initialWidth);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [choice, setChoice] = useState<MethodRunPanel>("difference");
  const [active, setActive] = useState<Partial<Record<MethodRunPanel, string>>>({});
  const [hint, setHint] = useState<Hint>();

  useEffect(() => {
    const element = root.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry!.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!hint?.pinned) return;
    const close = (event: PointerEvent) => {
      if (!(event.target as Element | null)?.closest?.(".n4-mrc-mark, .n4-mrc-tip")) setHint(undefined);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [hint?.pinned]);

  const rows = useMemo(() => chartRows(series, expanded), [series, expanded]);
  const lanes = useMemo(() => chartLanes(rows, modes, marks), [rows, modes, marks]);
  const clockMap = useMemo(() => new Map(clocks.map(clock => [clock.id, clock])), [clocks]);
  const clockOrder = useMemo(() => new Map(clocks.map((clock, index) => [clock.id, index])), [clocks]);
  const groups = useMemo(() => {
    const sizes = new Map<string, number>();
    for (const item of series) if (item.group) sizes.set(item.group.id, (sizes.get(item.group.id) ?? 0) + 1);
    return [...sizes].filter(([, size]) => size > 1).map(([id]) => id);
  }, [series]);
  const present = {
    difference: marks.some(mark => mark.panel === "difference"),
    time: marks.some(mark => mark.panel === "time"),
  };
  const recorded = new Set(marks.map(mark => `${mark.mode}\u0000${mark.panel}`));
  const wide = width >= 760;
  const panels: MethodRunPanel[] = wide ? ["difference", "time"]
    : [choice === "time" || !present.difference ? "time" : "difference"];
  const showModes = modes.length > 1;
  const labelWidth = width < 520 ? 118 : width < 900 ? 168 : 210;
  const modeWidth = showModes ? 38 : 0;
  const panelWidth = Math.max(120, Math.floor((width - labelWidth - modeWidth - 2) / panels.length));
  const scales: Record<MethodRunPanel, Scale> = useMemo(() => ({
    difference: differenceScale(marks.filter(mark => mark.panel === "difference").map(mark => mark.value), panelWidth),
    time: ratioScale(marks.filter(mark => mark.panel === "time").map(mark => mark.value), panelWidth),
  }), [marks, panelWidth]);
  const placed = useMemo(() => {
    const result = new Map<string, Record<MethodRunPanel, PlacedMark[]>>();
    for (const lane of lanes) {
      result.set(lane.id, {
        difference: placeMarks(groupClose(lane.marks.difference, scales.difference), scales.difference),
        time: placeMarks(groupClose(lane.marks.time, scales.time), scales.time),
      });
    }
    return result;
  }, [lanes, scales]);
  const selectedIds = useMemo(() => new Set(selected), [selected]);
  const markByKey = useMemo(() => {
    const map = new Map<string, { mark: DisplayMark; lane: ChartLane }>();
    for (const lane of lanes) for (const panel of ["difference", "time"] as const) {
      for (const item of placed.get(lane.id)![panel]) map.set(item.mark.key, { mark: item.mark, lane });
    }
    return map;
  }, [lanes, placed]);
  const navigation = useMemo(() => {
    const result: Record<MethodRunPanel, PlacedMark[][]> = { difference: [], time: [] };
    for (const panel of ["difference", "time"] as const) {
      result[panel] = lanes.map(lane => [...placed.get(lane.id)![panel]].sort((a, b) => a.x - b.x || a.offset - b.offset))
        .filter(list => list.length);
    }
    return result;
  }, [lanes, placed]);

  const totals = useMemo(() => {
    let shown = 0, repeated = 0, numbered = 0, grouped = 0, ranges = 0, crowded = 0;
    for (const lane of lanes) for (const panel of panels) for (const mark of lane.marks[panel]) {
      shown += mark.members.length;
      if (mark.members.length > 1) {
        repeated += mark.members.length - 1;
        numbered++;
      }
    }
    for (const lists of placed.values()) for (const panel of panels) for (const item of lists[panel]) {
      if (item.crowded) crowded++;
      if (item.mark.range) {
        ranges++;
        grouped += item.mark.members.length;
      }
    }
    return { shown, repeated, numbered, grouped, ranges, crowded };
  }, [lanes, placed, panels.join()]);

  function focusMark(panel: MethodRunPanel, key: string) {
    setActive(previous => ({ ...previous, [panel]: key }));
    buttons.current.get(key)?.focus();
  }
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const target = (event.target as HTMLElement).closest<HTMLButtonElement>(".n4-mrc-mark");
    if (event.key === "Escape") {
      if (hint) {
        setHint(undefined);
        event.stopPropagation();
      }
      return;
    }
    if (!target) return;
    const panel = target.dataset.panel as MethodRunPanel;
    const key = target.dataset.key!;
    const lists = navigation[panel];
    const laneIndex = lists.findIndex(list => list.some(item => item.mark.key === key));
    if (laneIndex < 0) return;
    const list = lists[laneIndex]!;
    const index = list.findIndex(item => item.mark.key === key);
    const current = list[index]!;
    const nearest = (other: PlacedMark[]) => other.reduce((best, item) =>
      Math.abs(item.x - current.x) < Math.abs(best.x - current.x) ? item : best);
    let next: PlacedMark | undefined;
    if (event.key === "ArrowRight") next = list[index + 1];
    else if (event.key === "ArrowLeft") next = list[index - 1];
    else if (event.key === "ArrowDown" && lists[laneIndex + 1]) next = nearest(lists[laneIndex + 1]!);
    else if (event.key === "ArrowUp" && lists[laneIndex - 1]) next = nearest(lists[laneIndex - 1]!);
    else if (event.key === "Home") next = event.ctrlKey ? lists[0]![0] : list[0];
    else if (event.key === "End") next = event.ctrlKey ? lists.at(-1)!.at(-1) : list.at(-1);
    else return;
    event.preventDefault();
    if (next) focusMark(panel, next.mark.key);
  }
  function show(button: HTMLButtonElement, key: string, pinned: boolean) {
    const box = root.current?.getBoundingClientRect();
    const own = button.getBoundingClientRect();
    if (!box) return;
    setHint(previous => ({
      key, pinned: pinned || (previous?.pinned === true && previous.key === key),
      left: own.left + own.width / 2 - box.left, top: own.top - box.top,
    }));
  }
  function hide(key: string) {
    setHint(previous => previous && previous.key === key && !previous.pinned ? undefined : previous);
  }

  const inspected = hint && markByKey.get(hint.key);
  const tipLeft = hint ? Math.max(8, Math.min(hint.left - 150, width - 308)) : 0;

  function laneCell(lane: ChartLane, panel: MethodRunPanel) {
    const items = placed.get(lane.id)![panel];
    const scale = scales[panel];
    const panelMarks = navigation[panel];
    const firstKey = panelMarks[0]?.[0]?.mark.key;
    return <div key={panel} className="n4-mrc-lane" style={{ width: panelWidth, height: LANE }}>
      <svg width={panelWidth} height={LANE} aria-hidden="true" focusable="false">
        {scale.zero && <rect className="n4-mrc-zero" x={scale.zero.from} y={0} width={scale.zero.to - scale.zero.from} height={LANE} />}
        {scale.ticks.map(tick => <line key={tick.value} className="n4-mrc-grid" x1={tick.x} x2={tick.x} y1={0} y2={LANE} />)}
        {scale.reference !== undefined && <line className="n4-mrc-ref" x1={scale.reference} x2={scale.reference} y1={0} y2={LANE} />}
      </svg>
      {lane.row.baseline && scale.reference !== undefined
        && <span className={`n4-mrc-baseline${scale.reference > panelWidth - 70 ? " is-left" : ""}`} style={{ left: scale.reference }}>baseline</span>}
      {!lane.row.baseline && !items.length && recorded.has(`${lane.mode.id}\u0000${panel}`)
        && <span className="n4-mrc-none">not recorded</span>}
      {items.map(item => {
        const { mark } = item;
        const isSelected = mark.members.some(member => selectedIds.has(member.id));
        const fixtures = mark.members.map(member => member.fixtureLabel ?? member.fixture);
        const tab = (active[panel] && markByKey.has(active[panel]!) ? active[panel] : firstKey) === mark.key ? 0 : -1;
        return <button key={mark.key} type="button" data-key={mark.key} data-panel={panel}
          ref={element => { if (element) buttons.current.set(mark.key, element); else buttons.current.delete(mark.key); }}
          className={`n4-mrc-mark is-${panel} is-${mark.outcome ?? "time"}${mark.range ? " is-range" : ""}${item.crowded ? " is-crowded" : ""}`}
          style={{ left: item.x, top: LANE / 2 + item.offset, ...(mark.range && { minWidth: item.to - item.from + 2 * item.radius + 4 }) }}
          tabIndex={tab} aria-pressed={isSelected}
          aria-describedby={hint?.key === mark.key ? tipId : undefined}
          aria-label={`${rowName(lane.row)}, ${lane.mode.label}, ${plural(fixtures.length, "comparison")} on ${listed(fixtures)}: ${valueText(mark, clockMap, baselineLabel)}`}
          onFocus={event => { setActive(previous => ({ ...previous, [panel]: mark.key })); show(event.currentTarget, mark.key, false); }}
          onBlur={() => hide(mark.key)}
          onPointerEnter={event => event.pointerType === "mouse" && show(event.currentTarget, mark.key, false)}
          onPointerLeave={event => event.pointerType === "mouse" && hide(mark.key)}
          onClick={event => { show(event.currentTarget, mark.key, true); onSelect?.(mark.members.map(member => member.id)); }}>
          <Glyph mark={mark} radius={item.radius} span={item.to - item.from} clockIndex={mark.clock ? clockOrder.get(mark.clock) ?? 0 : 0} />
        </button>;
      })}
    </div>;
  }

  function axis(panel: MethodRunPanel) {
    const scale = scales[panel];
    const caption = panel === "difference"
      ? <><b>{differenceLabel ?? "Difference"}</b> vs {baselineLabel}<small>Log scale · 0 = identical</small></>
      : <><b>Time ÷ {baselineLabel} time</b><small>Log scale · left of 1× is faster</small></>;
    return <div key={panel} className="n4-mrc-axis" style={{ width: panelWidth }}>
      <span className="n4-mrc-caption">{caption}</span>
      <svg width={panelWidth} height={18} aria-hidden="true" focusable="false">
        {scale.zero && <rect className="n4-mrc-zero" x={scale.zero.from} y={0} width={scale.zero.to - scale.zero.from} height={18} />}
        {scale.ticks.map(tick => <text key={tick.value} x={tick.x} y={13} textAnchor="middle"
          className={tick.value === 0 || tick.value === 1 ? "is-reference" : undefined}>{tick.label}</text>)}
      </svg>
    </div>;
  }

  const seenGroups = new Set<string>();
  const laneRows = rows.map(row => {
    const rowLanes = lanes.filter(lane => lane.row === row);
    const header = row.group?.expanded && !seenGroups.has(row.group.id) ? row.group : undefined;
    if (header) seenGroups.add(header.id);
    const role = `is-${row.role}`;
    return <div key={row.id} className="n4-mrc-block">
      {header && <div className={`n4-mrc-group ${role}`}>
        <button type="button" className="n4-mrc-toggle" aria-expanded="true"
          onClick={() => setExpanded(previous => new Set([...previous].filter(id => id !== header.id)))}>
          <span aria-hidden="true" className="n4-mrc-caret">▾</span>{header.label}<small>{header.size} {header.unit}</small>
        </button>
      </div>}
      <div className={`n4-mrc-row ${role}${row.baseline ? " is-baseline" : ""}${row.group?.expanded ? " is-member" : ""}`}
        role="group" aria-label={rowName(row)}>
        <div className="n4-mrc-label" style={{ width: labelWidth }}>
          {row.group && !row.group.expanded ? <button type="button" className="n4-mrc-toggle" aria-expanded="false"
            aria-label={`${row.label}: show its ${row.group.size} ${row.group.unit}`}
            onClick={() => setExpanded(previous => new Set([...previous, row.group!.id]))}>
            <span aria-hidden="true" className="n4-mrc-caret">▸</span>
            {row.iconSrc && <img src={row.iconSrc} alt="" width={14} height={14} />}
            <span className="n4-mrc-name">{row.label}</span><small>{row.group.size} {row.group.unit}</small>
          </button> : <span className="n4-mrc-title" title={row.note}>
            {row.iconSrc && <img src={row.iconSrc} alt="" width={14} height={14} />}
            <span className="n4-mrc-name">{row.label}</span>
            {row.detail && <span className="n4-mrc-tag">{row.detail}</span>}
          </span>}
          <small className="n4-mrc-role">{[row.baseline && "Baseline", row.roleLabel, row.subtitle].filter(Boolean).join(" · ")}</small>
        </div>
        <div className="n4-mrc-lanes">
          {rowLanes.map(lane => <div key={lane.id} className="n4-mrc-laneline">
            {showModes && <span className={`n4-mrc-mode is-${lane.mode.id}`} style={{ width: modeWidth }}>{lane.mode.label}</span>}
            {panels.map(panel => laneCell(lane, panel))}
          </div>)}
        </div>
      </div>
    </div>;
  });

  const legendShapes = (panel: MethodRunPanel) => panel === "difference"
    ? (["pass", "warning", "fail", "measured"] as const).filter(outcome => marks.some(mark => mark.outcome === outcome))
      .map(outcome => <span key={outcome} className={`n4-mrc-key is-${outcome}`}>
        <Glyph mark={{ key: outcome, panel, low: 0, high: 0, range: false, values: [], outcome, members: [] }} radius={4.5} clockIndex={0} />
        {OUTCOMES[outcome]}</span>)
    : clocks.filter(clock => marks.some(mark => mark.clock === clock.id)).map(clock => <span key={clock.id}
      className="n4-mrc-key is-time" title={clock.description}>
      <Glyph mark={{ key: clock.id, panel, low: 1, high: 1, range: false, values: [], members: [] }} radius={4.5}
        clockIndex={clockOrder.get(clock.id) ?? 0} />{clock.label}</span>);

  return <section ref={root} className="n4-mrc" aria-labelledby={heading}>
    <header className="n4-mrc-head">
      <div>
        <h3 id={heading}>Runs against {baselineLabel}</h3>
        <p className="n4-mrc-count">
          {totals.shown ? `${plural(totals.shown, "recorded value")} in ${plural(rows.length, "row")}`
            + (totals.repeated ? `; ${totals.repeated} repeated values share ${plural(totals.numbered, "numbered mark")}` : "")
            + (totals.ranges ? `; ${totals.grouped} close values form ${plural(totals.ranges, "range mark")}` : "")
            + (totals.crowded ? `; ${plural(totals.crowded, "mark")} still overlap` : "") + "."
            : `No recorded comparison with ${baselineLabel} in this selection.`}
        </p>
      </div>
      <div className="n4-mrc-actions">
        {!wide && present.difference && present.time && <div role="group" aria-label="Measurement" className="n4-mrc-switch">
          {(["difference", "time"] as const).map(panel => <button key={panel} type="button" aria-pressed={panels[0] === panel}
            onClick={() => setChoice(panel)}>{PANELS[panel]}</button>)}
        </div>}
        {groups.length > 0 && <button type="button" className="n4-mrc-expand"
          onClick={() => setExpanded(groups.every(id => expanded.has(id)) ? new Set() : new Set(groups))}>
          {groups.every(id => expanded.has(id)) ? "Collapse groups" : "Expand every group"}
        </button>}
      </div>
    </header>
    {context.length > 0 && <ul className="n4-mrc-context">{context.map(line => <li key={line}>{line}</li>)}</ul>}
    <div className="n4-mrc-plot" onKeyDown={onKeyDown}>
      <div className="n4-mrc-axisrow">
        <span className="n4-mrc-corner" style={{ width: labelWidth + modeWidth }}>Implementation</span>
        {panels.map(axis)}
      </div>
      {laneRows}
    </div>
    {inspected && hint && <div id={tipId} role="tooltip" className={`n4-mrc-tip${hint.pinned ? " is-pinned" : ""}`}
      style={{ left: tipLeft, top: hint.top }}>
      <b>{rowName(inspected.lane.row)} · {inspected.lane.mode.label}</b>
      <span>{(() => {
        const { mark } = inspected;
        const show = mark.panel === "time" ? ratio : exact;
        return mark.range ? `${mark.members.length} values from ${show(mark.low)} to ${show(mark.high)}`
          : `${mark.members.length > 1 ? `${mark.members.length} identical values: ` : ""}${show(mark.low)}`;
      })()}
        {inspected.mark.panel === "difference" ? ` · ${differenceLabel ?? "difference"}` : ` the ${baselineLabel} time`}
        {inspected.mark.outcome && ` · ${OUTCOMES[inspected.mark.outcome]}`}
        {inspected.mark.clock && ` · ${clockMap.get(inspected.mark.clock)?.label ?? inspected.mark.clock}`}</span>
      <ul>{inspected.mark.members.slice(0, MAX_LISTED).map((member, index) => {
        const owner = inspected.lane.row.members.length > 1 ? inspected.lane.row.members.find(item => item.id === member.series) : undefined;
        return <li key={`${member.id}/${index}`}>{[member.fixtureLabel ?? member.fixture, owner && (owner.detail ?? owner.label),
          inspected.mark.range ? (member.panel === "time" ? ratio(member.value) : exact(member.value)) : undefined, member.detail].filter(Boolean).join(" · ")}</li>;
      })}
      {inspected.mark.members.length > MAX_LISTED && <li>and {inspected.mark.members.length - MAX_LISTED} more</li>}</ul>
      {inspected.lane.row.note && <small>{inspected.lane.row.note}</small>}
      <small>{hint.pinned ? "Selected in the run table. Escape closes." : "Select to show these runs in the table."}</small>
    </div>}
    <footer className="n4-mrc-legend">
      {panels.includes("difference") && present.difference && <span className="n4-mrc-keys"><b>Difference:</b> {legendShapes("difference")}</span>}
      {panels.includes("time") && present.time && <span className="n4-mrc-keys"><b>Time:</b> {legendShapes("time")}</span>}
      <span>A number counts identical recorded values in one mark; a pill spans close values of one outcome, listed when inspected.
        Vertical offsets within a lane only separate close values.</span>
      <span>Arrow keys move between marks; Enter selects the runs in the table.</span>
    </footer>
  </section>;
}

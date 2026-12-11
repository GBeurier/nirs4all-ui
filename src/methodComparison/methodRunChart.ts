/* View model of the method run chart: rows, lanes, merged marks and scales.
 * It arranges host-recorded values only. Every mark keeps the host ids it stands for,
 * and a merged mark only combines exactly equal recorded values within one lane. */

export type MethodRunOutcome = "pass" | "warning" | "fail" | "measured";
export type MethodRunPanel = "difference" | "time";

/** One implementation row of the chart. Series that share a group can be collapsed into one row. */
export interface MethodRunSeries {
  id: string;
  label: string;
  /** Short qualifier shown as a tag, such as a build name. */
  detail?: string;
  iconSrc?: string;
  /** Host role key, used as a style hook (`is-<role>`). */
  role: string;
  roleLabel: string;
  /** Qualifier of this series only, such as an entry point; not shown on a collapsed group row. */
  subtitle?: string;
  /** Rows of one group collapse into one row. `unit` names its members, such as "builds" (default "variants"). */
  group?: { id: string; label: string; iconSrc?: string; unit?: string };
  /** The comparator every value of the chart is recorded against. */
  baseline?: boolean;
  /** Caveat read with the row, such as a build that does not attest device dispatch. */
  note?: string;
}

export interface MethodRunMode {
  id: string;
  label: string;
}

/** A documented timing clock. Time marks from different clocks never merge. */
export interface MethodRunClock {
  id: string;
  label: string;
  description?: string;
}

/** One recorded value against the chart baseline. */
export interface MethodRunMark {
  /** Host identity of the recorded comparison, used for selection. */
  id: string;
  series: string;
  mode: string;
  fixture: string;
  fixtureLabel?: string;
  panel: MethodRunPanel;
  value: number;
  outcome?: MethodRunOutcome;
  clock?: string;
  /** Host text for the inspection tooltip, such as the two recorded times. */
  detail?: string;
}

export interface ChartRow {
  id: string;
  label: string;
  detail?: string;
  subtitle?: string;
  iconSrc?: string;
  role: string;
  roleLabel: string;
  baseline: boolean;
  note?: string;
  /** Set on a collapsed group row and on the members of an expanded group. */
  group?: { id: string; label: string; size: number; expanded: boolean; unit: string };
  members: MethodRunSeries[];
}

export interface MergedMark {
  key: string;
  panel: MethodRunPanel;
  value: number;
  outcome?: MethodRunOutcome;
  clock?: string;
  members: MethodRunMark[];
}

export interface ChartLane {
  id: string;
  row: ChartRow;
  mode: MethodRunMode;
  marks: Record<MethodRunPanel, MergedMark[]>;
}

/** Rows in host order. A group of two or more visible series is one row unless it is expanded. */
export function chartRows(series: readonly MethodRunSeries[], expanded: ReadonlySet<string>): ChartRow[] {
  const sizes = new Map<string, number>();
  for (const item of series) if (item.group) sizes.set(item.group.id, (sizes.get(item.group.id) ?? 0) + 1);
  const rows: ChartRow[] = [];
  const collapsed = new Map<string, ChartRow>();
  for (const item of series) {
    const size = item.group ? sizes.get(item.group.id)! : 1;
    const own = { id: item.id, label: item.label, role: item.role, roleLabel: item.roleLabel, baseline: !!item.baseline,
      members: [item], ...(item.detail && { detail: item.detail }), ...(item.iconSrc && { iconSrc: item.iconSrc }),
      ...(item.subtitle && { subtitle: item.subtitle }),
      ...(item.note && { note: item.note }) };
    if (!item.group || size < 2) {
      rows.push(own);
      continue;
    }
    const group = { id: item.group.id, label: item.group.label, size, expanded: expanded.has(item.group.id), unit: item.group.unit ?? "variants" };
    if (group.expanded) {
      rows.push({ ...own, group });
      continue;
    }
    const existing = collapsed.get(group.id);
    if (existing) {
      existing.members.push(item);
      if (item.note && !existing.note?.includes(item.note)) existing.note = [existing.note, item.note].filter(Boolean).join(" ");
      continue;
    }
    const row: ChartRow = { id: `group:${group.id}`, label: item.group.label, role: item.role, roleLabel: item.roleLabel,
      baseline: false, group, members: [item], ...(item.group.iconSrc && { iconSrc: item.group.iconSrc }),
      ...(item.note && { note: item.note }) };
    collapsed.set(group.id, row);
    rows.push(row);
  }
  return rows;
}

/** One lane per row and mode. Exactly equal values with the same outcome or clock share a mark. */
export function chartLanes(rows: readonly ChartRow[], modes: readonly MethodRunMode[], marks: readonly MethodRunMark[]): ChartLane[] {
  const rowOf = new Map<string, ChartRow>();
  for (const row of rows) for (const member of row.members) rowOf.set(member.id, row);
  const lanes = new Map<string, ChartLane>();
  for (const row of rows) for (const mode of modes) {
    lanes.set(JSON.stringify([row.id, mode.id]), { id: `${row.id}\u0000${mode.id}`, row, mode, marks: { difference: [], time: [] } });
  }
  const merged = new Map<string, MergedMark>();
  for (const mark of marks) {
    const row = rowOf.get(mark.series);
    const lane = row && lanes.get(JSON.stringify([row.id, mark.mode]));
    if (!lane || !Number.isFinite(mark.value)) continue;
    const key = JSON.stringify([lane.id, mark.panel, mark.value, mark.outcome ?? null, mark.clock ?? null]);
    const existing = merged.get(key);
    if (existing) {
      existing.members.push(mark);
      continue;
    }
    const entry: MergedMark = { key, panel: mark.panel, value: mark.value, members: [mark],
      ...(mark.outcome && { outcome: mark.outcome }), ...(mark.clock && { clock: mark.clock }) };
    merged.set(key, entry);
    lane.marks[mark.panel].push(entry);
  }
  for (const lane of lanes.values()) for (const panel of ["difference", "time"] as const) {
    lane.marks[panel].sort((a, b) => a.value - b.value || a.key.localeCompare(b.key));
  }
  return [...lanes.values()];
}

export interface Tick {
  value: number;
  x: number;
  label: string;
}

export interface Scale {
  x(value: number): number;
  ticks: Tick[];
  /** Pixel band of exact zeros, when the difference scale has one. */
  zero?: { from: number; to: number };
  /** Pixel position of the baseline value (0 for differences, 1× for times). */
  reference?: number;
}

const superscript = (exponent: number) => `1e${exponent}`;

function decades(values: number[]) {
  const logs = values.map(Math.log10);
  return { low: Math.floor(Math.min(...logs)), high: Math.ceil(Math.max(...logs)) };
}

/**
 * Differences on a logarithmic magnitude axis with a separate band for exact zeros.
 * Negative values, if any, get their own mirrored logarithmic segment left of the zero band.
 */
export function differenceScale(values: readonly number[], width: number, pad = 12): Scale {
  const positive = values.filter(value => value > 0);
  const negative = values.filter(value => value < 0).map(Math.abs);
  const hasZero = values.some(value => value === 0) || (!positive.length && !negative.length);
  const zeroWidth = hasZero ? (positive.length || negative.length ? 34 : width - 2 * pad) : 0;
  const pos = positive.length ? decades(positive) : undefined;
  const neg = negative.length ? decades(negative) : undefined;
  const span = (range?: { low: number; high: number }) => range ? Math.max(1, range.high - range.low) : 0;
  const total = span(pos) + span(neg);
  const gap = 10;
  const segments = [neg, hasZero || undefined, pos].filter(Boolean).length;
  const usable = Math.max(10, width - 2 * pad - zeroWidth - gap * (segments - 1));
  const negWidth = total ? usable * span(neg) / total : 0;
  const posWidth = total ? usable * span(pos) / total : 0;
  let cursor = pad + negWidth;
  const negEnd = cursor;
  if (neg) cursor += gap;
  const zeroFrom = cursor;
  const zeroTo = zeroFrom + zeroWidth;
  if (hasZero) cursor = zeroTo + gap;
  const posFrom = cursor;
  function x(value: number) {
    if (value === 0) return (zeroFrom + zeroTo) / 2;
    if (value > 0 && pos) {
      const t = (Math.log10(value) - pos.low) / span(pos);
      return posFrom + Math.min(1, Math.max(0, t)) * posWidth;
    }
    if (value < 0 && neg) {
      const t = (Math.log10(-value) - neg.low) / span(neg);
      return negEnd - Math.min(1, Math.max(0, t)) * negWidth;
    }
    return (zeroFrom + zeroTo) / 2;
  }
  const ticks: Tick[] = [];
  const step = (range: { low: number; high: number }, room: number) =>
    Math.max(1, Math.ceil(span(range) / Math.max(1, Math.floor(room / 46))));
  if (neg) {
    const every = step(neg, negWidth);
    for (let e = neg.high; e >= neg.low; e -= every) ticks.push({ value: -(10 ** e), x: x(-(10 ** e)), label: `−${superscript(e)}` });
  }
  if (hasZero) ticks.push({ value: 0, x: x(0), label: "0" });
  if (pos) {
    const every = step(pos, posWidth);
    for (let e = pos.low; e <= pos.high; e += every) ticks.push({ value: 10 ** e, x: x(10 ** e), label: superscript(e) });
  }
  return { x, ticks, ...(hasZero && { zero: { from: zeroFrom, to: zeroTo }, reference: x(0) }) };
}

const ratioLabel = (value: number) => `${Number(value.toPrecision(2))}×`;

/** Time relative to the baseline on a logarithmic axis that always includes 1×. */
export function ratioScale(values: readonly number[], width: number, pad = 12): Scale {
  const finite = values.filter(value => value > 0 && Number.isFinite(value));
  const logs = [0, ...finite.map(Math.log10)];
  let low = Math.min(...logs);
  let high = Math.max(...logs);
  if (high - low < 0.6) {
    const middle = (high + low) / 2;
    low = middle - 0.3;
    high = middle + 0.3;
  }
  const margin = (high - low) * 0.06;
  low -= margin;
  high += margin;
  const x = (value: number) => pad + (Math.log10(value) - low) / (high - low) * (width - 2 * pad);
  const ticks: Tick[] = [];
  const room = Math.max(1, Math.floor((width - 2 * pad) / 52));
  const steps = high - low <= 1.4 ? [1, 2, 5] : [1];
  let candidates: number[] = [];
  for (let e = Math.floor(low); e <= Math.ceil(high); e++) for (const s of steps) candidates.push(s * 10 ** e);
  candidates = candidates.filter(value => Math.log10(value) >= low && Math.log10(value) <= high);
  const every = Math.max(1, Math.ceil(candidates.length / room));
  candidates.forEach((value, index) => {
    if (value === 1 || index % every === 0) ticks.push({ value, x: x(value), label: ratioLabel(value) });
  });
  const unique = [...new Map(ticks.map(tick => [tick.value, tick])).values()].sort((a, b) => a.value - b.value);
  return { x, ticks: unique.filter((tick, i) => tick.value === 1 || !unique.some((other, j) =>
    j !== i && other.value === 1 && Math.abs(other.x - tick.x) < 30)), reference: x(1) };
}

export function markRadius(count: number) {
  return count > 1 ? Math.min(10, 6.5 + Math.log10(count) * 2) : 4.5;
}

/** A displayed mark: one exact value (possibly repeated) or a labelled range of close values of one outcome or clock. */
export interface DisplayMark {
  key: string;
  panel: MethodRunPanel;
  outcome?: MethodRunOutcome;
  clock?: string;
  /** Exact merged values it stands for. A range mark holds several. */
  values: MergedMark[];
  members: MethodRunMark[];
  low: number;
  high: number;
  range: boolean;
}

export interface PlacedMark {
  mark: DisplayMark;
  x: number;
  /** Horizontal extent of a range mark, in pixels. */
  from: number;
  to: number;
  offset: number;
  radius: number;
  /** True when no free vertical slot was left and the mark overlaps a neighbour. */
  crowded: boolean;
}

/**
 * Close values of one outcome or clock become a range mark when more than `limit` of them follow each
 * other less than `gap` pixels apart, within `span` pixels. Different outcomes and clocks never share a mark.
 */
export function groupClose(marks: readonly MergedMark[], scale: Scale, gap = 10, span = 48, limit = 3): DisplayMark[] {
  const kinds = new Map<string, MergedMark[]>();
  for (const mark of marks) {
    const kind = JSON.stringify([mark.outcome ?? null, mark.clock ?? null]);
    kinds.set(kind, [...kinds.get(kind) ?? [], mark]);
  }
  const result: DisplayMark[] = [];
  const single = (mark: MergedMark): DisplayMark => ({ key: mark.key, panel: mark.panel, values: [mark], members: mark.members,
    low: mark.value, high: mark.value, range: false, ...(mark.outcome && { outcome: mark.outcome }), ...(mark.clock && { clock: mark.clock }) });
  for (const list of kinds.values()) {
    const sorted = [...list].sort((a, b) => a.value - b.value);
    let cluster: MergedMark[] = [];
    const flush = () => {
      if (cluster.length > limit) {
        const first = cluster[0]!;
        result.push({ key: `range:${first.key}`, panel: first.panel, values: cluster, members: cluster.flatMap(mark => mark.members),
          low: first.value, high: cluster.at(-1)!.value, range: true,
          ...(first.outcome && { outcome: first.outcome }), ...(first.clock && { clock: first.clock }) });
      } else result.push(...cluster.map(single));
      cluster = [];
    };
    for (const mark of sorted) {
      const x = scale.x(mark.value);
      if (cluster.length && (x - scale.x(cluster.at(-1)!.value) > gap || x - scale.x(cluster[0]!.value) > span)) flush();
      cluster.push(mark);
    }
    flush();
  }
  // Rare outcomes are placed last so that they stay on top of neighbouring marks.
  const rank = (mark: DisplayMark) => mark.outcome === "fail" ? 3 : mark.outcome === "warning" ? 2 : mark.outcome === "measured" ? 1 : 0;
  return result.sort((a, b) => rank(a) - rank(b) || a.low - b.low);
}

/** Deterministic vertical separation of nearby marks within one lane. Horizontal positions never change. */
export function placeMarks(marks: readonly DisplayMark[], scale: Scale, step = 6, slots = [0, -1, 1, -2, 2]): PlacedMark[] {
  const placed: PlacedMark[] = [];
  for (const mark of marks) {
    const from = scale.x(mark.low);
    const to = scale.x(mark.high);
    const radius = mark.range ? 7.5 : markRadius(mark.members.length);
    const half = (to - from) / 2 + radius;
    const x = (from + to) / 2;
    const clear = (offset: number) => placed.every(other => {
      const otherHalf = (other.to - other.from) / 2 + other.radius;
      return Math.abs(other.x - x) >= otherHalf + half - 1 || Math.abs(other.offset - offset) >= other.radius + radius - 1;
    });
    const slot = slots.find(candidate => clear(candidate * step));
    placed.push({ mark, x, from, to, offset: slot === undefined ? 0 : slot * step, radius, crowded: slot === undefined });
  }
  return placed;
}

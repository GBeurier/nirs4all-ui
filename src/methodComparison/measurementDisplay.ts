export const languageIcons: Record<string, string> = {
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
export function shortName(name: string): string {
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

export function compactNumber(value: number): string {
  const magnitude = Math.abs(value);
  return magnitude > 0 && (magnitude < 0.001 || magnitude >= 10000)
    ? value.toExponential(1).replace(".0e", "e").replace("e+", "e")
    : String(Number(value.toPrecision(3)));
}
import type { ComparisonMeasurement } from "./types.js";


export function referenceName(name: string): string {
  if (/^[\w.]+::\w+/.test(name)) return name.replace("::", " ");
  const path = name.split(".");
  return path.length > 2 && path.every(part => /^\w+$/.test(part))
    ? `${path[0]} ${path.at(-1)}` : shortName(name);
}

export function pairedSpeed(row: ComparisonMeasurement, baseline?: ComparisonMeasurement) {
  return baseline?.milliseconds != null &&
    row.timingComparable !== false && baseline.timingComparable !== false &&
    baseline.milliseconds > 0 &&
    row.milliseconds != null &&
    row.milliseconds > 0 &&
    row.timingScope &&
    row.timingScope === baseline.timingScope &&
    row.statistic === baseline.statistic
    ? baseline.milliseconds / row.milliseconds
    : undefined;
}

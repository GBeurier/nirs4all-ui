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

const referenceLibraries: Record<string, string> = {
  "beads toolbox": "BEADS",
  "gnu octave": "Octave",
  numpy: "NumPy",
  pywavelets: "pywt",
  r: "base",
  "scikit-learn": "sklearn",
  scipy: "SciPy",
};

/** Keep the source's free-form description in the reference details. */
export function compactReference(row: ComparisonMeasurement) {
  const libraryName = (name: string) => Object.hasOwn(referenceLibraries, name.toLowerCase())
    ? referenceLibraries[name.toLowerCase()]! : name;
  const source = row.symbol || row.name;
  if (row.name === "n4m" && row.language === "C++") {
    return { library: "n4m", method: row.symbol?.split(".").at(-1) };
  }
  const qualified = [...source.matchAll(/\b([\w-]+(?: toolbox)?)(?:::|\.)(?:[A-Za-z_]\w*\.)*([A-Za-z_]\w*)/gi)]
    .filter(call => call[0] === source || source.includes(" + ") || /::|\..+\./.test(call[0])
      || (call.index === 0 && /^[A-Z]/.test(call[2]!)));
  if (qualified.length) {
    const calls = qualified.slice(0, 2);
    // A composite control such as `astropy.units.spectral + spectral_density` keeps its second operand,
    // so that it is not mistaken for the reference it reconstructs.
    const [only] = calls;
    const operand = row.analyticalControl && calls.length === 1 && only?.index === 0
      ? /^\s*\+\s*([A-Za-z_]\w*)\s*$/.exec(source.slice(only[0].length))?.[1] : undefined;
    return {
      library: [...new Set(calls.map(call => libraryName(call[1]!)))].join(" + "),
      method: [...calls.map(call => call[2]!), ...operand ? [operand] : []].join(" + "),
    };
  }
  const octave = /^GNU Octave ([A-Za-z_]\w*)$/i.exec(source);
  if (octave) return { library: "Octave", method: octave[1]! };
  const versionedCall = /\b([A-Za-z][\w-]*)\s+\d+(?:\.\d+)+,\s*([A-Za-z_]\w*)(?=\s+with|\s*\()/i.exec(source);
  if (versionedCall) return { library: libraryName(versionedCall[1]!), method: versionedCall[2]! };
  const named = /\b(BEADS toolbox|NumPy|SciPy|scikit-learn|sklearn|statsmodels|PyWavelets|pywt|pybaselines|multiblock|mdatools|OpenSkill|TrueSkill|SHAP)\b/gi;
  const libraries = [...new Set([...source.matchAll(named)].map(match => libraryName(match[0])))];
  const library = /^[\w-]+$/.test(row.name) ? libraryName(row.name) : libraries.slice(0, 2).join(" + ") || row.name;
  const symbol = row.symbol?.trim();
  const prefix = `${library} `;
  const method = symbol?.toLowerCase().startsWith(prefix.toLowerCase()) ? symbol.slice(prefix.length) : symbol;
  return { library, method: method && method !== library ? method : undefined };
}

/** Compact comparator name for table cells. The complete identity belongs in the tooltip. */
export function comparatorLabel(row: ComparisonMeasurement): string {
  if (row.executionRoute === "native_c_abi" && row.language.toLowerCase() === "c++") return "n4m C++";
  const { library, method } = compactReference(row);
  return [library, method].filter(Boolean).join(" · ");
}

/** Preserve every stage of a measured callable chain across dataset-specific arguments. */
export function callableIdentity(symbol: string | undefined) {
  return symbol?.split(/\s+(?:->|→)\s+/)
    .map(stage => stage.split("(", 1)[0]!.trim()).filter(Boolean).join(" → ");
}

/** Every identifying field, for a tooltip. */
export function fullIdentity(name: string, row?: ComparisonMeasurement): string {
  return [name, row?.symbol, row?.language, row?.version, row?.comparisonProfile, row?.executionHost && `${row.executionHost} pipeline host`]
    .filter(Boolean).join(" · ");
}

export function archivedTimingLabel(row: ComparisonMeasurement) {
  return `Archived run · ${row.timingScope ?? "Timing scope not recorded"}`;
}

export function pairedSpeed(row: ComparisonMeasurement, baseline?: ComparisonMeasurement) {
  return baseline?.milliseconds != null &&
    row.timingSource === baseline.timingSource &&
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

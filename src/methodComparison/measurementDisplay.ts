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
  return String(Number(value.toPrecision(5)));
}

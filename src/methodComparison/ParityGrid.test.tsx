import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ParityGrid, parityChecks } from "./ParityGrid.js";
import type {
  ComparisonMeasurement,
  ComparisonMethod,
  ComparisonScenario,
  MethodCategory,
} from "./types.js";

const row = (
  name: string,
  language: string,
  checks: Partial<ComparisonMeasurement> = {},
): ComparisonMeasurement => ({
  name, language, status: "measured",
  ...(name === "Scalar" && { executionRoute: "native_c_abi" }),
  ...checks,
});

const method = (
  scenarios: Partial<ComparisonScenario>[],
  category?: MethodCategory,
): ComparisonMethod => ({
  id: "m",
  name: "M",
  family: "F",
  scenarios: scenarios.map((scenario, index) => ({
    id: `s${index}`,
    label: `s${index}`,
    libraries: [],
    variants: [],
    ...scenario,
  })),
  ...(category && {
    validation: { category, status: "pending", reason: "", variants: [] },
  }),
});

describe("parityChecks", () => {
  it("uses the measured portable comparison for builds in both modes", () => {
    const reference = row("pybaselines", "Python");
    const cpp = row("n4m", "C++", { referenceCheck: "fail", executionRoute: "native_c_abi" });
    const variant = row("BLAS", "C++", { implementationType: "build", nativeCheck: "pass",
      referenceCheck: "fail", reviewedReferenceLimit: "Numerical stopping differs from pybaselines." });
    const direct = { reference, native: cpp, variants: [variant], canonicalReferenceOperand: "reference" as const };
    const canonicalReference = { kind: "external" as const, measurement: reference };
    const cli = parityChecks({ ...method([direct]), canonicalReference });
    const sdk = parityChecks({ ...method([{ ...direct, native: row("Python SDK", "Python"),
      portableMatchesCpp: true, variants: [variant, cpp] }]), canonicalReference }, true);
    for (const strip of [cli, sdk]) {
      expect(strip.variants[0]?.summary).toBe("BLAS (C++) vs n4m C++: passed (1 passed)");
    }
  });

  it("reads each group in its own direction when native and reference outcomes conflict", () => {
    const strip = parityChecks(
      method([
        {
          reference: row("sklearn", "Python"),
          native: row("Scalar", "C++", { referenceCheck: "fail" }),
          variants: [
            row("py", "Python", { referenceCheck: "fail", nativeCheck: "pass" }),
            row("AVX2", "C++", { referenceCheck: "pass", nativeCheck: "fail" }),
          ],
          libraries: [
            row("pls", "R", { referenceCheck: "pass", nativeCheck: "fail" }),
          ],
        },
      ]),
    );
    expect(strip.reference).toMatchObject({ kind: "reference", status: "fail" });
    expect(strip.bindings.map((bar) => bar.status)).toEqual(["pass", "pending", "pending", "pending", "pending"]);
    expect(strip.variants.map((bar) => bar.status)).toEqual(["fail"]);
    expect(strip.thirdParty.map((bar) => bar.status)).toEqual(["pass"]);
    expect(strip.thirdParty[0]?.summary).toContain("vs reference");
  });

  it("separates an original method from a missing reference and checks third parties against native", () => {
    const scenarios = [
      {
        native: row("Scalar", "C++"),
        libraries: [
          row("lib", "R", { referenceCheck: "pass", nativeCheck: "fail" }),
        ],
      },
    ];
    const original = parityChecks(method(scenarios, "original"));
    expect(original.reference.kind).toBe("original");
    expect(original.thirdParty[0]?.status).toBe("fail");
    expect(original.thirdParty[0]?.summary).toContain("vs native");
    expect(parityChecks(method(scenarios)).reference).toMatchObject({
      kind: "missing",
      status: "pending",
    });
  });

  it("keeps measured third-party marks on audited cards and pending marks on unfinished cards", () => {
    const reference = row("scikit-learn", "Python");
    const direct = method([
      {
        reference, canonicalReferenceOperand: "reference", native: row("Scalar", "C++"),
        libraries: [row("pls", "R", { referenceCheck: "pass" })],
      },
      {
        reference: row("NumPy calculation", "Python"), native: row("Scalar", "C++"),
        libraries: [row("pls", "R"), row("analytical control", "Python", { analyticalControl: true })],
      },
    ], "reproducible_reference");
    const candidate: ComparisonMethod = {
      ...direct, canonicalReference: { kind: "external", measurement: reference },
      bindingValidation: { native: {}, n4a: {} },
    };
    expect(parityChecks(candidate).thirdParty.map(entry => entry.status)).toContain("pending");
    expect(parityChecks({ ...candidate, validation: { ...candidate.validation!, status: "validated" } }).thirdParty)
      .toMatchObject([{ key: "pls|R|", status: "pass", summary: "pls (R) vs reference: passed (1 passed)" }]);
  });

  it("keeps unmeasured bindings pending and never derives a parity nuance from stochastic metadata", () => {
    const scenario = {
      stochastic: true,
      seedPolicy: "varies" as const,
      reference: row("ref", "Python"),
      native: row("Scalar", "C++", { referenceCheck: "pass" }),
      variants: [
        row("wasm", "JS", { nativeCheck: "unavailable" }),
        row("py", "Python"),
        row("r", "R", { nativeCheck: "informational" }),
      ],
    };
    const strip = parityChecks(method([scenario]));
    expect(strip.reference.status).toBe("pass");
    expect(strip.bindings.map((bar) => bar.status)).toEqual(["pending", "nuance", "pending", "pending", "pending"]);
    const nonReplayable = parityChecks(
      method([scenario], "nonreplayable_reference"),
    );
    expect(nonReplayable.reference.status).toBe("nuance");
    expect(nonReplayable.reference.summary).toContain("1 passed");
  });

  it("keeps a comparison pending when any recorded scenario has no verdict", () => {
    const reference = row("ref", "Python");
    const strip = parityChecks(method([
      { reference, native: row("Scalar", "C++", { referenceCheck: "pass" }) },
      { reference, native: row("Scalar", "C++") },
    ]));
    expect(strip.reference.status).toBe("pending");
    expect(strip.reference.summary).toContain("1 passed, 1 not recorded");
  });

  it("keeps an SDK reference pass when an additional protocol is informational", () => {
    const reference = row("ref", "Python");
    const strip = parityChecks(method([
      { reference, native: row("SDK", "Python", { referenceCheck: "pass" }) },
      { reference, native: row("SDK", "Python", { referenceCheck: "informational" }) },
    ]), true);
    expect(strip.reference.status).toBe("pass");
    expect(strip.reference.summary).toContain("1 passed");
    expect(strip.reference.summary).toContain("1 informational");
  });

  it("qualifies each SDK binding that agrees with the independent reference", () => {
    const reference = row("ref", "Python");
    const strip = parityChecks(method([
      { reference, native: row("Python SDK", "Python", { referenceCheck: "pass" }) },
      { reference, native: row("WASM SDK", "JavaScript", { referenceCheck: "pass",
        bindingConformance: { basis: "portable Methods pipeline", outcome: "pass" } }) },
    ]), true);
    expect(strip.reference.status).toBe("pass");
    expect(strip.bindings.map(bar => [bar.key, bar.status])).toEqual([
      ["python", "pass"], ["r", "pending"], ["js_wasm", "pass"], ["octave", "pending"], ["rust", "pending"],
    ]);
  });

  it("keeps the SDK reference check pending when only a direct scientific control was compared", () => {
    const strip = parityChecks(method([{
      reference: row("NumPy", "Python", { standaloneControl: true }),
      native: row("WASM SDK", "JavaScript", { referenceCheck: "pass" }),
    }]), true);
    expect(strip.reference.status).toBe("pending");
    expect(strip.reference.summary).toContain("tested against standalone control");
  });

  it("keeps binding comparisons from deciding the native reference verdict", () => {
    const strip = parityChecks(method([{
      reference: row("ref", "Python"),
      variants: [
        row("spectrum", "Python", { primaryBinding: true, referenceCheck: "pass" }),
        row("axis", "Python", { primaryBinding: true, referenceCheck: "fail" }),
      ],
    }]));
    expect(strip.reference.status).toBe("pending");
    expect(strip.reference.summary).toContain("1 not recorded");
    expect(strip.bindings.find(bar => bar.key === "python")?.status).toBe("fail");
  });

  it("keeps the native reference verdict scoped to scenarios on the C++ route", () => {
    const strip = parityChecks(method([
      { reference: row("matched", "R"), native: row("Scalar", "C++", { referenceCheck: "pass" }) },
      { reference: row("registry", "Python"), variants: [row("registry binding", "Python", { primaryBinding: true })] },
    ]));
    expect(strip.reference.status).toBe("pass");
    expect(strip.reference.summary).toContain("matched");
    expect(strip.reference.summary).not.toContain("registry");
  });

  it("keeps recorded conformance and its stated basis when grouping comparisons by binding", () => {
    const conformance = { basis: "portable n4m via Python", outcome: "pass" as const };
    const strip = parityChecks(method([{
      native: row("Scalar", "C++"),
      variants: [
        row("Methods R · Fit", "R", { bindingRoute: "r", bindingConformance: conformance }),
        row("Methods R · Replay", "R", { bindingRoute: "r", nativeCheck: "pass" }),
        row("Methods Rust · linked", "Rust", { bindingRoute: "rust_linked", bindingConformance: conformance }),
        row("Methods Rust · dynamic", "Rust", { bindingRoute: "rust_dynamic", nativeCheck: "pass" }),
        row("Methods Octave", "Octave", { bindingRoute: "octave", nativeCheck: "unavailable" }),
        row("BLAS libn4m", "C++", { implementationType: "build", nativeCheck: "pass" }),
      ],
    }]));
    expect(strip.bindings.map(bar => bar.key)).toEqual(["python", "r", "js_wasm", "octave", "rust"]);
    expect(strip.bindings[1]?.summary).toContain("R vs portable n4m via Python or C++: passed (2 passed)");
    expect(strip.bindings[4]?.summary).toContain("Rust vs portable n4m via Python (linked) or C++ (dynamic): passed (2 passed)");
    expect(strip.variants).toHaveLength(1);
    const html = renderToStaticMarkup(<ParityGrid strip={strip} />);
    expect(html).toContain("Octave: check pending");
  });

  it("uses the SDK runner only in SDK mode", () => {
    const report = method([{
      reference: row("ref", "R"),
      native: row("n4m WASM SDK", "JavaScript", { referenceCheck: "pass" }),
    }]);
    expect(parityChecks(report).reference.status).toBe("pending");
    expect(parityChecks(report, true).reference.status).toBe("pass");
  });

  it("keeps a second direct output in the reference verdict", () => {
    const report = method([{
      reference: row("ref", "Python"),
      native: row("Scalar", "C++", { referenceCheck: "pass" }),
      variants: [row("Axis", "C++", { executionRoute: "native_c_abi", referenceCheck: "fail" })],
    }]);
    expect(parityChecks(report).reference.status).toBe("fail");
  });

  it("lets a failure win over a pass across scenarios", () => {
    const scenario = (check: "pass" | "fail") => ({
      reference: row("ref", "Python"),
      native: row("Scalar", "C++", { referenceCheck: check }),
    });
    const strip = parityChecks(method([scenario("pass"), scenario("fail")]));
    expect(strip.reference.status).toBe("fail");
    expect(strip.reference.summary).toContain("1 failed, 1 passed");
  });
});

describe("parityChecks with a canonical reference", () => {
  it("keeps verified binding coverage visible alongside individual unrecorded comparisons", () => {
    const report = method([{
      canonicalReferenceOperand: "reference", native: row("Scalar", "C++"),
      variants: [row("Python binding", "Python", { bindingRoute: "python" })],
    }]);
    report.bindingValidation = { native: { python: { state: "pass", detail: "Required comparison passed." } }, n4a: {} };
    expect(parityChecks(report).bindings.find(cell => cell.key === "python"))
      .toMatchObject({ status: "pass", summary: "Python · Required comparison passed." });
  });

  it("shows a measured SDK binding check against the portable pipeline", () => {
    const cpp = row("Scalar", "C++");
    const report: ComparisonMethod = {
      ...method([{
        reference: cpp, canonicalReferenceOperand: "reference",
        native: row("Python SDK", "Python", { referenceCheck: "pass" }),
        variants: [row("R SDK", "R", { implementationType: "binding", bindingRoute: "r",
          nativeCheck: "pass", nativeDelta: { metric: "Maximum absolute spectral difference", value: 0 } })],
      }]),
      canonicalReference: { kind: "native", measurement: cpp },
    };
    const binding = parityChecks(report, true).bindings.find(cell => cell.key === "r");
    expect(binding).toMatchObject({ status: "pass", summary: "R vs portable n4m pipeline: passed (1 passed)" });
  });

  it("says a binding was not compared with the reference when only its C++ check was recorded", () => {
    const astropy = row("astropy", "Python", { symbol: "astropy.units.spectral" });
    const report: ComparisonMethod = {
      ...method([{
        reference: row("astropy.units.spectral + spectral_density", "Python", { analyticalControl: true }),
        native: row("Scalar", "C++", { referenceCheck: "pass" }),
        variants: [row("py", "Python", { implementationType: "binding", bindingRoute: "python", nativeCheck: "pass" })],
      }]),
      canonicalReference: { kind: "external", measurement: astropy },
    };
    const strip = parityChecks(report);
    const python = strip.bindings.find(cell => cell.key === "python");
    expect(python?.status).toBe("pending");
    expect(python?.summary).toContain("1 not compared with the reference");
    expect(python?.summary).not.toContain("not recorded");
    // Without a canonical reference an unreported check keeps the owner's wording.
    expect(parityChecks(method([{ native: row("Scalar", "C++"), reference: astropy,
      variants: [row("py", "Python", { implementationType: "binding", bindingRoute: "python" })] }]))
      .bindings.find(cell => cell.key === "python")?.summary).toContain("check pending");
  });
});

describe("parityChecks with a binding measured against the canonical reference and the C++ run", () => {
  const mdatools = row("mdatools", "R", { symbol: "mdatools::prep.ref2km", canonicalImplementation: true });
  const wasm = (checks: Partial<ComparisonMeasurement>) => row("Methods npm / WASM · output", "JavaScript",
    { implementationType: "binding", bindingRoute: "js_wasm", ...checks });
  const scenario = (binding: ComparisonMeasurement) => ({
    reference: mdatools, canonicalReferenceOperand: "reference" as const,
    native: row("Scalar", "C++", { referenceCheck: "pass" }), variants: [binding],
  });
  const { canonicalImplementation: _canonical, ...canonicalMeasurement } = mdatools;
  const report = (scenarios: Partial<ComparisonScenario>[]): ComparisonMethod => ({
    ...method(scenarios), canonicalReference: { kind: "external", measurement: canonicalMeasurement },
  });
  const wasmCell = (report: ComparisonMethod) => parityChecks(report).bindings.find(cell => cell.key === "js_wasm")!;

  it("counts the reference verdict of a binding that is not bit-identical to C++", () => {
    // kubelka_munk gaussian/fraction: nativeCheck fails at tolerance 0 (1.1368683772161603e-13) and the reference check passes.
    const dual = wasm({ nativeCheck: "fail", referenceCheck: "pass" });
    const cell = wasmCell(report([scenario(dual), scenario(dual)]));
    expect(cell.status).toBe("pass");
    expect(cell.summary).toBe("JavaScript vs reference: passed (2 passed)");
  });

  it("keeps a failed reference check, and its reviewed limit, whatever the C++ run shares", () => {
    const shared = wasm({ nativeCheck: "pass", referenceCheck: "fail" });
    const limited = { ...shared, reviewedReferenceLimit: "The authored solver amplifies rounding on uniform spectra." };
    const passes = wasm({ nativeCheck: "pass", referenceCheck: "pass" });
    expect(wasmCell(report([scenario(passes), scenario(shared)])).status).toBe("fail");
    const partial = wasmCell(report([scenario(passes), scenario(limited)]));
    expect(partial.status).toBe("partial");
    expect(partial.summary).toContain("1 failed, 1 passed");
  });

  it("does not turn a failed C++ check into a reference verdict when no reference check was recorded", () => {
    const cell = wasmCell(report([scenario(wasm({ nativeCheck: "fail" }))]));
    expect(cell.status).toBe("pending");
    expect(cell.summary).toContain("1 not compared with the reference");
  });
});

describe("parityChecks with a shared binding-only conformance run", () => {
  const mdatools = row("mdatools::prep.ref2km", "R", { symbol: "mdatools::prep.ref2km", canonicalImplementation: true });
  const { canonicalImplementation: _canonical, ...canonicalMeasurement } = mdatools;
  const report = (scenarios: Partial<ComparisonScenario>[]): ComparisonMethod => ({
    ...method(scenarios), canonicalReference: { kind: "external", measurement: canonicalMeasurement },
  });
  const binding = (language: string, bindingRoute: string, checks: Partial<ComparisonMeasurement> = {}) =>
    row(`Methods ${language}`, language, { implementationType: "binding", bindingRoute, ...checks });
  /** kubelka_munk: every binding is measured against mdatools, and the C++ run is the canonical operand's partner. */
  const measured: Partial<ComparisonScenario> = {
    reference: mdatools, canonicalReferenceOperand: "reference", comparisonProtocol: "live_spectral_v1/kubelka_munk",
    native: row("Scalar", "C++", { referenceCheck: "pass" }),
    variants: ["JavaScript:js_wasm", "R:r", "Rust:rust_linked"].map(item => {
      const [language, route] = item.split(":") as [string, string];
      return binding(language, route, { nativeCheck: "pass", referenceCheck: "pass" });
    }),
  };
  /** The generic-binding-conformance-v1 scenario of the receipts: rows compared with the portable build, no reference. */
  const basis = { basis: "portable n4m via Python", outcome: "pass" as const };
  const sharedFixture = (): Partial<ComparisonScenario> => ({
    id: "generic-binding-conformance-v1", label: "Binding conformance · shared fixture",
    native: row("n4m", "Python", { status: "baseline", primaryBinding: true, bindingRoute: "python", version: "1.6.0" }),
    variants: [
      ["JavaScript", "js_wasm"], ["R", "r"], ["R", "r"], ["Rust", "rust_linked"], ["Rust", "rust_dynamic"],
    ].map(([language, route]) => binding(language!, route!, {
      nativeCheck: "pass", bindingConformance: basis,
      nativeDelta: { value: 1.6480569013779018e-16, metric: "max. scaled error", tolerance: 1e-9, acceptance: "maximum" },
    })),
  });
  const cell = (strip: ReturnType<typeof parityChecks>, key: string) => strip.bindings.find(item => item.key === key)!;

  it.each([false, true])("preserves a recorded reference failure even when agreement with the owner was measured (SDK: %s)", sdk => {
    const evaluated = report([{ ...measured, variants: [binding("R", "r", {
      referenceCheck: "fail", referenceDelta: { value: 1, metric: "max. absolute error" },
      nativeCheck: "pass", nativeDelta: { value: 0, metric: "max. absolute error" },
    })] }]);
    expect(cell(parityChecks(evaluated, sdk), "r").summary).toBe("R vs reference: failed (1 failed)");
  });

  it("does not count it as a canonical comparison that was not made", () => {
    const strip = parityChecks(report([measured, measured, sharedFixture()]));
    for (const key of ["js_wasm", "r", "rust"]) expect(cell(strip, key).status).toBe("pass");
    expect(cell(strip, "js_wasm").summary).toBe("JavaScript vs reference: passed (2 passed)");
    expect(cell(strip, "r").summary).not.toContain("not compared");
    // It is no evidence for the canonical comparison either: a binding it alone describes stays pending.
    const only = parityChecks(report([measured, sharedFixture()]));
    expect(cell(only, "octave")).toMatchObject({ status: "pending", summary: "Octave: check pending" });
    expect(parityChecks(report([sharedFixture()])).bindings.map(item => item.status)).toEqual(Array(5).fill("pending"));
  });

  it.each<[string, Partial<ComparisonScenario>]>([
    ["declares a canonical operand", { canonicalReferenceOperand: "reference" }],
    ["declares a comparison protocol", { comparisonProtocol: "live_spectral_v1/kubelka_munk" }],
    ["records a reference", { reference: mdatools }],
    ["records a C++ run", { native: row("Scalar", "C++") }],
    ["records a third-party library", { libraries: [row("pybaselines", "Python", { referenceCheck: "pass" })] }],
    ["was requested but not executed", { executed: false }],
    ["includes a compute build", { variants: [...sharedFixture().variants!,
      row("BLAS libn4m", "C++", { implementationType: "build", bindingConformance: basis, nativeCheck: "pass" })] }],
  ])("still counts it as not compared with the reference when it %s", (_case, declared) => {
    const strip = parityChecks(report([measured, measured, { ...sharedFixture(), ...declared }]));
    expect(cell(strip, "js_wasm")).toMatchObject({ status: "pending" });
    expect(cell(strip, "js_wasm").summary).toContain("2 passed, 1 not compared with the reference");
  });

  it("still counts it when a row names no conformance basis or carries a reference verdict", () => {
    const shared = sharedFixture();
    const [wasm, ...rest] = shared.variants!;
    const { bindingConformance: _basis, ...unstated } = wasm!;
    const unnamed = parityChecks(report([measured, { ...shared, variants: [unstated, ...rest] }]));
    expect(cell(unnamed, "js_wasm").summary).toContain("1 not compared with the reference");
    const judged = parityChecks(report([measured, { ...shared, variants: [{ ...wasm!, referenceCheck: "pass" }, ...rest] }]));
    expect(cell(judged, "js_wasm").summary).toContain("1 not compared with the reference");
  });
});

describe("parityChecks with a declared reference comparison whose reference was not recorded", () => {
  const mdatools = row("mdatools::prep.ref2km", "R", { symbol: "mdatools::prep.ref2km" });
  const report = (scenarios: Partial<ComparisonScenario>[]): ComparisonMethod => ({
    ...method(scenarios), canonicalReference: { kind: "external", measurement: mdatools },
  });
  const cpp = (referenceCheck?: "pass" | "fail") => row("Scalar", "C++", referenceCheck ? { referenceCheck } : {});
  const passed = { reference: mdatools, canonicalReferenceOperand: "reference" as const, native: cpp("pass") };
  /** The owner declared the comparison with the reference, but the reference run is absent. */
  const unrecorded = { canonicalReferenceOperand: "reference" as const, native: cpp() };

  it("keeps the C++ reference mark pending instead of skipping the declared comparison", () => {
    const strip = parityChecks(report([passed, passed, passed, passed, passed, unrecorded]));
    expect(strip.reference).toMatchObject({ kind: "reference", status: "pending" });
    expect(strip.reference.summary).toContain("not checked (5 passed, 1 not recorded)");
    expect(parityChecks(report([passed, passed, passed, passed, passed])).reference.status).toBe("pass");
  });

  it("counts it whether or not the C++ run was recorded, and never as a pass", () => {
    const strip = parityChecks(report([passed, { canonicalReferenceOperand: "reference" }]));
    expect(strip.reference).toMatchObject({ status: "pending" });
    expect(strip.reference.summary).toContain("1 passed, 1 not recorded");
    // Nothing recorded at all is still a missing reference, not a pass.
    expect(parityChecks(report([{ canonicalReferenceOperand: "reference" }])).reference).toMatchObject({ kind: "missing", status: "pending" });
  });

  it("lets a recorded failure win, and does not count a run that declared no reference comparison", () => {
    const failed = { ...passed, native: cpp("fail") };
    expect(parityChecks(report([passed, failed, unrecorded])).reference.status).toBe("fail");
    // A run with no declared operand is not a declared comparison with the reference.
    const undeclared = parityChecks(report([passed, { native: cpp() }]));
    expect(undeclared.reference.status).toBe("pass");
    expect(undeclared.reference.summary).toContain("(1 passed)");
  });
});

describe("ParityGrid", () => {
  it("renders labelled groups with a text alternative and no timing", () => {
    const html = renderToStaticMarkup(
      <ParityGrid
        strip={parityChecks(
          method([
            {
              reference: row("sklearn", "Python"),
              native: row("Scalar", "C++", {
                referenceCheck: "pass",
                milliseconds: 12,
              }),
              variants: [row("py", "Python", { nativeCheck: "pass" })],
            },
          ]),
        )}
      />,
    );
    for (const text of [
      ">Bindings</span>",
      "n4mc-parity-ref is-pass",
      "Python vs C++: passed",
    ])
      expect(html).toContain(text);
    expect(html).not.toContain(" ms");
    expect(html).not.toContain(">Variants</span>");
    expect(html).not.toContain(">Third party</span>");
    expect(html).not.toContain(">Ref</span>");
  });

  it("shows pending SDK bindings alongside populated variant and third-party groups", () => {
    const report = method([{
      native: row("n4m SDK", "Python"),
      reference: row("sklearn", "Python"),
      variants: [row("BLAS", "Python", { implementationType: "build", nativeCheck: "pass" })],
      libraries: [row("R pls", "R", { referenceCheck: "pass" })],
    }]);
    const html = renderToStaticMarkup(<ParityGrid strip={parityChecks(report, true)} />);
    expect(html).toContain(">Third party</span>");
    expect(html).toContain(">Variants</span>");
    expect(html).toContain(">Bindings</span>");
    expect(html).toContain("Python: pipeline comparison not recorded");
    expect(html).toContain("BLAS (Python) vs n4m SDK: passed");
    expect(html.indexOf(">Variants</span>")).toBeLessThan(html.indexOf("BLAS (Python) vs n4m SDK"));
    const bindingOnly = renderToStaticMarkup(<ParityGrid strip={parityChecks(method([{}]), true)} />);
    expect(bindingOnly).not.toContain(">Third party</span>");
    expect(bindingOnly).not.toContain(">Variants</span>");
  });
});

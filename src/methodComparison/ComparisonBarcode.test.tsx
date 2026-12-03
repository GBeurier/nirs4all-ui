import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ComparisonBarcode, parityStrip } from "./ComparisonBarcode.js";
import { methodEvidence } from "./evidence.js";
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
): ComparisonMeasurement => ({ name, language, status: "measured", ...checks });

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

describe("parityStrip", () => {
  it("reads each group in its own direction when native and reference outcomes conflict", () => {
    const strip = parityStrip(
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
    expect(strip.bindings.map((bar) => bar.status)).toEqual(["pass", "fail"]);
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
    const original = parityStrip(method(scenarios, "original"));
    expect(original.reference.kind).toBe("original");
    expect(original.thirdParty[0]?.status).toBe("fail");
    expect(original.thirdParty[0]?.summary).toContain("vs native");
    expect(parityStrip(method(scenarios)).reference).toMatchObject({
      kind: "missing",
      status: "pending",
    });
  });

  it("keeps unavailable and unrecorded checks grey and never derives a nuance from stochastic metadata", () => {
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
    const strip = parityStrip(method([scenario]));
    expect(strip.reference.status).toBe("pass");
    expect(strip.bindings.map((bar) => bar.status)).toEqual([
      "pending",
      "pending",
      "nuance",
    ]);
    const nonReplayable = parityStrip(
      method([scenario], "nonreplayable_reference"),
    );
    expect(nonReplayable.reference.status).toBe("nuance");
    expect(nonReplayable.reference.summary).toContain("1 passed");
  });

  it("keeps a comparison pending when any recorded scenario has no verdict", () => {
    const reference = row("ref", "Python");
    const strip = parityStrip(method([
      { reference, native: row("Scalar", "C++", { referenceCheck: "pass" }) },
      { reference, native: row("Scalar", "C++") },
    ]));
    expect(strip.reference.status).toBe("pending");
    expect(strip.reference.summary).toContain("1 passed, 1 not recorded");
  });

  it("includes every output of a reference check made through the primary binding", () => {
    const strip = parityStrip(method([{
      reference: row("ref", "Python"),
      variants: [
        row("spectrum", "Python", { primaryBinding: true, referenceCheck: "pass" }),
        row("axis", "Python", { primaryBinding: true, referenceCheck: "fail" }),
      ],
    }]));
    expect(strip.reference.status).toBe("fail");
    expect(strip.reference.summary).toContain("1 failed, 1 passed");
    expect(strip.bindings).toHaveLength(0);
  });

  it("lets a failure win over a pass across scenarios", () => {
    const scenario = (check: "pass" | "fail") => ({
      reference: row("ref", "Python"),
      native: row("Scalar", "C++", { referenceCheck: check }),
    });
    const strip = parityStrip(method([scenario("pass"), scenario("fail")]));
    expect(strip.reference.status).toBe("fail");
    expect(strip.reference.summary).toContain("1 failed, 1 passed");
  });
});

describe("ComparisonBarcode", () => {
  it("renders labelled groups with a text alternative and no timing", () => {
    const html = renderToStaticMarkup(
      <ComparisonBarcode
        evidence={methodEvidence(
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
      ">Ref</span>",
      ">Bindings</span>",
      ">Third party</span>",
      "Reference parity: Native vs reference sklearn: passed (1 passed).",
      "n4mc-parity-ref is-pass",
      "n4mc-parity-bar is-pass",
      "Third-party implementations: none recorded.",
    ])
      expect(html).toContain(text);
    expect(html).not.toContain(" ms");
  });
});

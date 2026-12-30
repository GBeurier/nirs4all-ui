# Changelog

Versions are `X.Y.Z`. A patch release only contains fixes and purely additive, backward-compatible features.

## [0.4.2] - 2026-12-30

### Added

- Compare grouped records with `ComparisonTable` and show gaps with `Sparkline`.
- Render measured distributions, intervals and channel correlations from host summaries with `BinnedDistribution`, `IntervalPlot` and `CorrelationProfile`.

### Fixed

- Scope spectral annotation styles to their own chart layer.

## [0.4.1] - 2026-12-30

### Added

- Choose methods and edit their parameters with `NodePicker`, `NodeSettings` and `SettingControl`. The picker and the controls use the same host-supplied descriptions.
- Review files, IO proposals and loaded partitions in `DatasetSpecBuilder`. Saving requires a successful load of the current draft and file selection.
- Edit named columns and review split choices in `PipelineBuilder`. The host qualifies each execution or export route for the current inputs and pipeline.
- Switch between sources and targets in `ProjectPlayground`, with optional project-wide undo and redo. Inspect completed and failed variants, searches and trials in `RunInspector`.
- Mount these components from the standalone browser entry. Hosts retain file access, persistence and execution.

## [0.4.0] - 2026-12-30

### Changed (breaking)

- `nirs4all-ui/brand`: the brand `nirs4all-repository` is now `nirs4all-recipes`, with its folder `assets/brands/nirs4all-recipes` and its logos. The old id is refused.
- `getStudioPipelinePresets()` returns the presets of nirs4all-recipes 0.3.0: their steps name the classes of `n4m`, for nirs4all 1.11, and `catalog_variants` gives the id of the recipe of each task. `scripts/sync-studio-presets.py --recipes` copies the snapshot of Recipes in the place of the YAML files of Studio.
- Seven classification presets no longer offer `n4m.roles.OSC`, so a run of them gives other scores. It read the class numbers as a quantity: the same classes under other names gave another score. The regression presets keep it.

## 0.3.16

### Added (public API)

- `nirs4all-ui/methodComparison` and the browser entry: `MethodRunChart` / `mountMethodRunChart`, a run chart for one method. It draws one row per implementation series and one lane per execution mode, a logarithmic difference panel with a separate band for exact zeros, and a time-ratio panel around 1×. Builds of one binding collapse into one expandable row. Exactly equal values share one numbered mark, and more than three close values of one outcome or clock form a dashed range mark; outcomes and clocks are never merged. Marks are keyboard navigable (one tab stop per panel, arrow keys, Enter), labelled for assistive technology and inspectable on hover, focus or tap. The host supplies the series, recorded marks, clocks, baseline label, coverage statements and selected ids, and receives the selected ids. Narrow layouts show one panel with a switch.

## 0.3.15

- `nirs4all-ui/methodComparison`: optional `ComparisonMethod.sdkRecipe` (`SdkRecipe`) for a method whose only execution is an SDK recipe, a composition of owner calls with no single native operation. The compact card shows an "SDK recipe · checked per scope" reference with a disclosure that lists the composition, each scope and the control it is checked against, and the documentation links. It draws no reference result, delta or pending state, and the method keeps its category. A method without `sdkRecipe` renders exactly as before.

## 0.3.14

- Restore the catalog card’s original comparison layout, with the C++ speed multiplier on the stopwatch line below the numerical delta.

## 0.3.13

- Make the reference timing easier to spot on catalog cards and show the same stopwatch and ratio in the method details opened from catalog links.

## 0.3.12

- Show a timing result beside the scientific reference on Methods catalog cards, including elapsed-time ratios recovered from matched standalone and live spectral receipts. Label the C++ baseline and cards without a matched measurement.

## 0.3.11

- Methods catalog cards show the reference time relative to native C++ when matched timings are recorded, even if the numerical comparison was summarized from other runs.

## 0.3.10

- Methods comparison tables show the scientific reference elapsed time relative to native C++ when both timings come from the same benchmark case and scope.

## 0.3.6

The Methods catalog shows CLI and n4a evidence in two visible frames under the shared reference. Quick views and documentation use the same framed summary and dataset filter. Cards use measured third-party verdicts on audited profiles and keep pending markers for unfinished qualification.

## 0.3.4

Patch release for the Methods comparison UI. Every change is additive or a display fix: no existing export, prop, wire format or CSS class is removed or renamed.

### Added (public API)

- `nirs4all-ui/methodComparison`: `PipelineRunOverview`, `projectPipelineRuns` and their types (`PipelineRunDetails`, `PipelineRunOverviewProps`, `PipelineRunCase`, `PipelineRunPoint`). `PipelineRunOverview` takes an optional `mode` prop (default `n4a pipeline`).
- `nirs4all-ui/browser`: `mountPipelineRunOverview` and `projectPipelineRuns`.
- Optional evidence fields on `ComparisonMeasurement`, `ComparisonScenario` and `ComparisonMethod`: `canonicalReference` (`CanonicalReference`), `canonicalReferenceOperand`, `standaloneControl`, `canonicalImplementation`, `referenceOtherVersion`, `analyticalControl`, `executionHost` and `reviewedReferenceLimit`.

### Fixed

- A check that the owner recorded against an independent comparator of the run (the native C++ run, an analytical or standalone control, or the diagnostic library) is now shown with that comparator and its difference, instead of "Comparison not recorded", when the canonical reference was not run in that scenario. The canonical baseline and its edges are unchanged, and the card, parity marks and C++ score still count canonical results only. An unrelated third-party reference is not promoted to a comparator.
- The delta of a recorded check names its actual comparator (for example `vs n4m C++`) rather than the canonical reference, in the summary, the run chart and the data table. The tooltip gives the complete identity.
- The canonical reference row is marked as the reference in the full details table. An analytical control used as a comparator is marked "Control", and a diagnostic witness is marked "Exploratory", instead of "Pending" or "Comparison not recorded".
- A baseline no longer shows a lone "0%" elapsed-time change when no other implementation was timed against it.
- The fitted-axis output of the native C++ run is labelled "Native C++ output" instead of "Native variant".
- Bindings keep their product name (for example `Core WASM SDK`) instead of a verbose callable symbol. The symbol stays in the tooltip.
- A composite control keeps both operands in its compact label (`astropy · spectral + spectral_density`), so it is no longer shown as the canonical reference.
- An exact zero is displayed as `0` instead of `0.0`.
- Parity marks say "not compared with the reference" instead of "not recorded" when a method has a canonical reference and the check has no canonical comparison.
- The run chart states its conclusion in words, names the execution mode in the data table caption and explains the rounding and missing-value conventions.
- A binding that carries a measured check against the canonical reference is judged by that verdict and its numeric delta in the summary, the details table, the card marks and the run chart. Its separately measured check against the C++ run (for example bit identity at tolerance 0) no longer decides the result. The summary discloses it in its own labelled detail (for example "Not bit-identical to n4m C++ · 2 of 6", which names its comparator), and the details table adds one sentence to the case result. A binding with no recorded reference check keeps the C++ check, with its own comparator and delta. A failed reference check, and its reviewed limit, is never replaced by a C++ pass.
- The result tooltip of a binding with a separate C++ check no longer repeats the owner note of the first grouped case as if it described every case when the notes differ.
- An external warning is read from the check that carries it, so a group with one warned case reads "1 external warning" instead of "1 limited comparison".
- A run that only compares bindings with one another is no longer counted as a canonical comparison that was not made: in the card's binding marks, and in the catalog filter for a missing reference. Every row of the run must state its `bindingConformance.basis`, and the run must declare no `canonicalReferenceOperand`, `comparisonProtocol`, `reference`, C++ run, library, reference check or reference delta, and must have been executed. A run that declares any of these is still counted, and a binding that has no other recorded check stays "check pending".
- A run that declares `canonicalReferenceOperand: "reference"` but records no reference measurement keeps the C++ reference mark pending ("1 not recorded") instead of being skipped, and the card's text alternative states it. A recorded failure still decides the mark, and the C++ results, deltas and failed-binding counts are unchanged.

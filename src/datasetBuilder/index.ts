/**
 * nirs4all-ui `datasetBuilder` domain — the reusable multimodal Dataset Builder.
 *
 * A self-contained wizard (Source → Rôle → Colonnes → Validation) that turns
 * heterogeneous, already-parsed source descriptors into a nirs4all dataset
 * config. Same package boundary as the rest of nirs4all-ui: local UI state only,
 * NO file IO, network, browser globals, or runtime execution — hosts parse files
 * into `DatasetSource`s and receive the exported config.
 *
 * The pure engine (detection, validation, schema, export) is exported alongside
 * the components so hosts (or a Python/WASM backend) can reuse the same logic.
 *
 * `MultimodalDatasetBuilder` is the controlled variant for multisource imports:
 * the host keeps files, the draft and owner validation; the wizard only
 * forwards picked/dropped `File` objects and mapping edits.
 *
 * A default stylesheet ships at `nirs4all-ui/assets/datasetBuilder.css`.
 *
 * Consumed as `nirs4all-ui/datasetBuilder`.
 */

// --- types + pure engine ---
export * from "./types.js";
export * from "./roles.js";
export * from "./locale.js";
export * from "./detect.js";
export * from "./schema.js";
export * from "./validate.js";
export * from "./exportConfig.js";

// --- default icons ---
export { DEFAULT_ICONS, icon, type BuilderIconKey } from "./icons.js";

// --- presentational components ---
export * from "./DatasetBuilder.js";
export * from "./DatasetWizardStepper.js";
export * from "./SourceSummaryCard.js";
export * from "./RoleSelectionCards.js";
export * from "./ColumnMappingTable.js";
export * from "./PartitionPreview.js";
export * from "./DatasetSourceConfigPanel.js";
export * from "./LiveValidationCard.js";

// --- controlled multimodal import wizard (host owns files, draft, owner checks) ---
export * from "./multimodalTypes.js";
export * from "./multimodalBuilderModel.js";
export * from "./MultimodalDatasetBuilder.js";
export {
  OwnerProposalList,
  type OwnerProposalAlternative,
  type OwnerProposalDisplay,
  type OwnerProposalListProps,
  type OwnerProposalOverrideChoice,
} from "./OwnerProposalList.js";
export * from "./DatasetSpecBuilder.js";

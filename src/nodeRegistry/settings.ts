import type { N4mManifest, N4mManifestMethod, N4mManifestParam } from "./n4m.js";

type NumericForm = { type: "int" | "float"; min?: number | null; max?: number | null };
export type SettingForm =
  | NumericForm
  | { type: "list"; items?: NumericForm }
  | { type: "enum"; choices: readonly string[] }
  | { type: "bool" | "text" | "unset" | "raw" };

export interface NodeSetting {
  name: string;
  required?: boolean;
  default?: unknown;
  forms?: readonly SettingForm[];
  help?: string;
}

export interface NodeDescription {
  ref: string;
  aliases?: readonly string[];
  roles?: readonly string[];
  sentence?: string;
  inputs?: Readonly<Record<string, string>>;
  required_when?: readonly { input: string; parameter: string; values: readonly unknown[] }[];
  params: readonly NodeSetting[];
}

type SettingsManifest = Omit<N4mManifest, "methods"> & {
  methods: readonly (N4mManifestMethod & Pick<NodeDescription, "required_when">)[];
};

function nativeForm(param: N4mManifestParam): SettingForm {
  const { type, min, max, choices } = param;
  switch (type) {
    case "bool": return { type };
    case "enum": return { type, choices };
    case "int": case "double": return { type: type === "int" ? "int" : "float", min, max };
    case "int_array": case "double_array":
      return { type: "list", items: { type: type === "int_array" ? "int" : "float", min, max } };
  }
}

/** One picker entry per method, including all declared uses of dual-role methods. */
export function describeMethodNodes(manifest: SettingsManifest): NodeDescription[] {
  return manifest.methods.filter(method => method.node_kinds.length > 0).map(method => ({
    ref: "n4m:" + method.method_id,
    roles: method.node_kinds,
    inputs: method.inputs,
    required_when: method.required_when ?? [],
    params: method.params.map(param => ({
      name: param.name,
      required: param.required,
      default: param.default,
      forms: [nativeForm(param)],
    })),
  }));
}

/** Lookup is for display only. Hosts retain the original reference and own any translation. */
export function resolveNode(nodes: readonly NodeDescription[], ref: string): NodeDescription | undefined {
  const exact = nodes.filter(node => node.ref === ref);
  if (exact.length) return exact.length === 1 ? exact[0] : undefined;
  const matches = nodes.filter(node => node.aliases?.includes(ref));
  return matches.length === 1 ? matches[0] : undefined;
}

export type NodeValues = Readonly<Record<string, unknown>>;

export function nodeInputs(node: NodeDescription, values: NodeValues) {
  const inputs = { ...node.inputs };
  for (const condition of node.required_when ?? []) {
    const name = condition.parameter;
    const value = Object.hasOwn(values, name) ? values[name] : node.params.find(p => p.name === name)?.default;
    if (condition.values.includes(value)) inputs[condition.input] = "required";
  }
  return Object.entries(inputs).filter(([, need]) => need !== "none");
}

export function acceptsSetting(form: SettingForm, value: unknown): boolean {
  switch (form.type) {
    case "bool": return typeof value === "boolean";
    case "text": return typeof value === "string";
    case "enum": return typeof value === "string" && form.choices.includes(value);
    case "int": case "float":
      return typeof value === "number" && Number.isFinite(value)
        && (form.type === "float" || Number.isSafeInteger(value))
        && (form.min == null || value >= form.min) && (form.max == null || value <= form.max);
    case "list": {
      const items = form.items;
      return Array.isArray(value) && (!items || value.every(item => acceptsSetting(items, item)));
    }
    case "unset": return value === null;
    case "raw": return false;
  }
}

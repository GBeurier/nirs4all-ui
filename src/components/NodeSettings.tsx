import {
  acceptsSetting, nodeInputs, resolveNode,
  type NodeDescription, type NodeSetting, type NodeValues, type SettingForm,
} from "../nodeRegistry/settings.js";
import { DraftField, INVALID, parseJson, parseNumber, valueText } from "../pipelineEditor/controls.js";

interface NodeSelection {
  nodes: readonly NodeDescription[];
  reference: string;
}

export interface NodePickerProps extends NodeSelection {
  onPick: (reference: string) => void;
}

export function NodePicker({ nodes, reference, onPick }: NodePickerProps) {
  const selected = resolveNode(nodes, reference);
  return (
    <select className="n4settings" aria-label="Choose a node" value={selected?.ref ?? ""}
      onChange={event => onPick(event.currentTarget.value)}>
      {!selected && <option value="" disabled>{reference ? `Unknown node · ${reference}` : "Choose a node"}</option>}
      {nodes.map(node => <option key={node.ref} value={node.ref}>{node.ref} {node.roles?.join(" / ")}</option>)}
    </select>
  );
}

export interface NodeSettingsProps extends NodeSelection {
  values: NodeValues;
  /** An undefined value asks the host to remove the override. */
  onEdit: (name: string, value: unknown) => void;
  /** Evidence for this reference on the current host, supplied by the host. */
  qualification?: string;
}

export interface SettingControlProps {
  setting: NodeSetting;
  value: unknown;
  onEdit: NodeSettingsProps["onEdit"];
}

function hint(form: SettingForm): string {
  if (form.type === "list") return form.items ? `JSON list of ${hint(form.items)} values` : "JSON list";
  if (form.type !== "float" && form.type !== "int") return form.type;
  return [form.type === "int" ? "integer" : "number", form.min != null && `≥ ${form.min}`,
    form.max != null && `≤ ${form.max}`].filter(Boolean).join(" ");
}

export function SettingControl({ setting, value, onEdit }: SettingControlProps) {
  const { name, forms = [] } = setting;
  const editable = forms.filter(form => form.type !== "unset" && form.type !== "raw");
  const single = editable.length === 1 ? editable[0] : undefined;
  const commit = (next: unknown) => onEdit(name, next);
  if (!editable.length) return <span>Host editor required <code>{valueText(value)}</code></span>;
  if (value !== undefined && !forms.some(form => acceptsSetting(form, value))) {
    return <span role="alert">Unsupported value <code>{valueText(value)}</code></span>;
  }
  if (single?.type === "bool" || single?.type === "enum") {
    const choices = single.type === "enum" ? single.choices : [true, false];
    return (
      <select aria-label={name} value={value == null ? "" : String(value)}
        onChange={event => commit(choices.find(choice => String(choice) === event.currentTarget.value))}>
        <option value="" disabled>Not set</option>
        {choices.map(choice => <option key={String(choice)} value={String(choice)}>
          {typeof choice === "boolean" ? choice ? "Yes" : "No" : choice}
        </option>)}
      </select>
    );
  }
  const numeric = single?.type === "int" || single?.type === "float";
  const parse = (draft: string) => {
    const next = numeric ? parseNumber(draft, single.type === "int")
      : single?.type === "text" ? draft : parseJson(draft);
    return editable.some(form => acceptsSetting(form, next)) ? next : INVALID;
  };
  return (
    <>
      <DraftField label={name} text={value == null ? "" : single?.type === "text" ? String(value) : JSON.stringify(value)}
        inputMode={numeric ? "decimal" : "text"} parse={parse} onCommit={commit} />
      <small>{single ? hint(single) : `JSON · ${editable.map(hint).join(" or ")}`}</small>
    </>
  );
}

export function NodeSettings({ nodes, reference, values, onEdit, qualification }: NodeSettingsProps) {
  const node = resolveNode(nodes, reference);
  if (!node) return <p role="status">Unknown or ambiguous node · {reference} · Unqualified</p>;
  const visible = (p: NodeSetting, index: number) => index < 5 || p.required || Object.hasOwn(values, p.name);
  const more = node.params.filter((p, index) => !visible(p, index));
  const field = (setting: NodeSetting) => {
    const { name } = setting;
    const changed = Object.hasOwn(values, name);
    const value = changed ? values[name] : setting.default ?? undefined;
    return (
      <div className="n4settings-field" key={name}>
        <strong>{name}{setting.required && " · Required"}</strong>
        <SettingControl setting={setting} value={value} onEdit={onEdit} />
        {changed && <button type="button" aria-label={`Reset ${name}`} onClick={() => onEdit(name, undefined)}>Reset</button>}
        {setting.help && <small>{setting.help}</small>}
      </div>
    );
  };
  return (
    <fieldset className="n4settings" key={reference}>
      <legend>{reference}</legend>
      {reference !== node.ref && <code>{node.ref}</code>}
      <span role="status">{qualification || "Unqualified"}</span>
      {node.sentence && <p>{node.sentence}</p>}
      {nodeInputs(node, values).map(([name, need]) => <small key={name}>{name} · {need}</small>)}
      {Object.keys(values).filter(name => !node.params.some(p => p.name === name)).map(name =>
        <div role="alert" key={name}>Unknown setting · {name} <code>{valueText(values[name])}</code></div>)}
      {node.params.filter(visible).map(field)}
      {more.length > 0 && <details><summary>More settings ({more.length})</summary>{more.map(field)}</details>}
    </fieldset>
  );
}

import React, { useMemo, useState } from "react";
import { useData } from "../hooks/useData";
import type { Company } from "../types";
import { MandatoryLabel, MandatoryLegend } from "./Mandatory";
import { Select } from "./Select";
import { Spinner } from "./Spinner";

type NpdRow = { id: string; [key: string]: string | number | boolean | null | undefined };

type Field = { key: string; label: string; numeric?: boolean; suggestions?: string[]; options?: string[] };

const PLY_OPTIONS = ["2", "3", "5", "7"];

// Paper layers from the top down. The seventh-ply columns keep the names used by the item sheet.
const LAYERS = [
  { label: "Top Layer", gsm: "psL1", bf: "psL1Bf" },
  { label: "Fluting 1", gsm: "psF1", bf: "psF1Bf" },
  { label: "Backing 1", gsm: "psL2", bf: "psL2Bf" },
  { label: "Fluting 2", gsm: "psF2", bf: "psF2Bf" },
  { label: "Backing 2", gsm: "psL3", bf: "psL3Bf" },
  { label: "Fluting 3", gsm: "rsf4", bf: "rsf4Bf" },
  { label: "Backing 3", gsm: "rsl5", bf: "rsf5Bf" },
];

const SIZE_GROUPS: Array<{ title: string; fields: Field[] }> = [
  {
    title: "Box ID Size (mm)",
    fields: [
      { key: "lengthId", label: "Length (ID)", numeric: true },
      { key: "breadthId", label: "Breadth (ID)", numeric: true },
      { key: "heightId", label: "Height (ID)", numeric: true },
    ],
  },
  {
    title: "Box OD Size (mm)",
    fields: [
      { key: "lengthOd", label: "Length (OD)", numeric: true },
      { key: "breadthOd", label: "Breadth (OD)", numeric: true },
      { key: "heightOd", label: "Height (OD)", numeric: true },
    ],
  },
];

const BASIC_FIELDS: Field[] = [
  { key: "erp", label: "ERP Code" },
  {
    key: "boxType",
    label: "Box Type",
    suggestions: ["RSC", "DIE CUT SHEET", "ROTARY TRAY", "TRAY", "2 PLY LINER", "2 PLY ROLL", "HORIZONTAL PLATE", "VERTICAL PLATE", "U/C PLATE"],
  },
  { key: "noOfParts", label: "No Of Parts", options: ["1", "2"] },
  { key: "stitchingGluing", label: "Stitching/Gluing", suggestions: ["Gluing", "Stitching"] },
];

const OTHER_FIELDS: Field[] = [
  { key: "fluteType", label: "Flute Type" },
  { key: "takeUpFactor", label: "Take up Factor", numeric: true },
  { key: "ups", label: "UPS", numeric: true },
  { key: "uom", label: "UOM" },
  { key: "gstRate", label: "GST Rate (%)", numeric: true },
  { key: "flapSize", label: "Flap Size (mm)", numeric: true },
  { key: "deckleSize", label: "Deckle Size (mm)", numeric: true },
  { key: "cuttingSize", label: "Cutting Size", numeric: true },
  { key: "topPaperShade", label: "Top Paper Shade" },
  { key: "backingPaperShade", label: "Backing Paper Shade" },
  { key: "printingColour1", label: "Printing Colour 1" },
  { key: "printingColour2", label: "Printing Colour 2" },
];

const ALL_FIELDS: Field[] = [
  ...BASIC_FIELDS,
  ...SIZE_GROUPS.flatMap((group) => group.fields),
  ...LAYERS.flatMap((layer) => [
    { key: layer.gsm, label: `${layer.label} GSM`, numeric: true },
    { key: layer.bf, label: `${layer.label} BF`, numeric: true },
  ]),
  ...OTHER_FIELDS,
];

const INPUT_CLASS =
  "w-full border-2 border-black rounded p-2 text-black focus:outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600 transition-colors";

function toText(value: unknown) {
  return value === null || value === undefined ? "" : String(value).trim();
}

function initialValues(row: NpdRow | null) {
  const values: Record<string, string> = {
    itemName: toText(row?.itemName),
    customerName: toText(row?.customerName),
    ply: toText(row?.ply),
  };
  ALL_FIELDS.forEach((field) => {
    values[field.key] = toText(row?.[field.key]);
  });
  return values;
}

export function NpdItemForm({ row, onSaved, onCancel }: { row: NpdRow | null; onSaved: () => void; onCancel: () => void }) {
  const [companies] = useData<Company>("companies", []);
  const [initial] = useState(() => initialValues(row));
  const [values, setValues] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const setValue = (key: string, value: string) => setValues((prev) => ({ ...prev, [key]: value }));

  const customerOptions = useMemo(() => {
    const names = companies.filter((company) => company.active !== "No").map((company) => company.name.trim());
    if (initial.customerName) names.push(initial.customerName);
    return [...new Set(names)].sort((a, b) => a.localeCompare(b)).map((name) => ({ value: name, label: name }));
  }, [companies, initial.customerName]);

  const plyOptions = initial.ply && !PLY_OPTIONS.includes(initial.ply) ? [...PLY_OPTIONS, initial.ply] : PLY_OPTIONS;
  const layerCount = Math.min(LAYERS.length, Math.max(0, Number(values.ply) || 0));
  const visibleLayers = LAYERS.slice(0, layerCount);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const next: Record<string, string> = { ...values, itemName: values.itemName.trim() };
    if (!next.itemName) return;

    // A layer that the chosen ply does not have must not keep a GSM typed for an earlier choice.
    if (next.ply !== initial.ply) {
      LAYERS.slice(layerCount).forEach((layer) => {
        next[layer.gsm] = "";
        next[layer.bf] = "";
      });
    }

    const payload: Record<string, string | boolean | null> = {
      id: row?.id || crypto.randomUUID(),
      rejectDuplicates: true,
    };
    // Only send what changed, so an edit cannot disturb values that came from the sheet.
    Object.keys(next).forEach((key) => {
      const value = next[key].trim();
      if (value !== initial[key]) payload[key] = value || null;
    });
    // The server compares the name and customer together, so they travel as a pair.
    if (next.itemName !== initial.itemName || next.customerName !== initial.customerName) {
      payload.itemName = next.itemName;
      payload.customerName = next.customerName || null;
    }
    if (next.customerName !== initial.customerName) {
      payload.companyId = companies.find((company) => company.name.trim() === next.customerName)?.id || null;
    }
    if (!row) {
      payload.npdId = payload.id;
      payload.date = new Date().toLocaleDateString("en-CA");
      payload.timestamp = new Date().toISOString();
    }

    setSaving(true);
    setError("");
    try {
      const token = window.localStorage.getItem("authToken") || "";
      const response = await fetch("/api/npd", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || "Failed to save the NPD item.");
      }
      window.dispatchEvent(new CustomEvent("sync-data-npd"));
      onSaved();
    } catch (err) {
      setError((err as Error).message || "Failed to save the NPD item.");
      setSaving(false);
    }
  };

  const renderField = (field: Field) => {
    const id = `npd-${field.key}`;
    return (
      <div key={field.key} className="flex flex-col space-y-1">
        <label htmlFor={id} className="font-bold text-black">{field.label}</label>
        {field.options ? (
          <select id={id} value={values[field.key]} onChange={(e) => setValue(field.key, e.target.value)} className={INPUT_CLASS}>
            <option value="">Select...</option>
            {[...new Set([...field.options, initial[field.key]])].filter(Boolean).map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </select>
        ) : (
          <input
            id={id}
            // Sheet values can hold text in a number column; a number input would show those as blank.
            type={field.numeric && !Number.isNaN(Number(initial[field.key])) ? "number" : "text"}
            min={0}
            step="any"
            list={field.suggestions ? `${id}-list` : undefined}
            value={values[field.key]}
            onChange={(e) => setValue(field.key, e.target.value)}
            className={INPUT_CLASS}
          />
        )}
        {field.suggestions ? (
          <datalist id={`${id}-list`}>
            {field.suggestions.map((option) => <option key={option} value={option} />)}
          </datalist>
        ) : null}
      </div>
    );
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-4xl space-y-5 rounded-lg border border-black bg-white p-6 shadow-sm">
      <h3 className="text-lg font-bold uppercase text-black">{row ? "Edit NPD Item" : "Add NPD Item"}</h3>
      <MandatoryLegend />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="flex flex-col space-y-1">
          <MandatoryLabel htmlFor="npd-itemName" label="Item Name" required className="font-bold text-black" />
          <input id="npd-itemName" value={values.itemName} onChange={(e) => setValue("itemName", e.target.value)} required autoFocus className={INPUT_CLASS} />
        </div>
        <div className="flex flex-col space-y-1">
          <label htmlFor="npd-customerName" className="font-bold text-black">Customer Name</label>
          <Select id="npd-customerName" options={customerOptions} value={values.customerName} onChange={(value) => setValue("customerName", value)} placeholder="Select company..." />
          <span className="text-xs text-slate-600">Leave blank if any customer can order it.</span>
        </div>
        {BASIC_FIELDS.map(renderField)}
      </div>

      {SIZE_GROUPS.map((group) => (
        <fieldset key={group.title}>
          <legend className="mb-2 font-black uppercase text-black">{group.title}</legend>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">{group.fields.map(renderField)}</div>
        </fieldset>
      ))}

      <fieldset>
        <legend className="mb-2 font-black uppercase text-black">Paper Specification</legend>
        <div className="flex max-w-[200px] flex-col space-y-1">
          <label htmlFor="npd-ply" className="font-bold text-black">Ply</label>
          <select id="npd-ply" value={values.ply} onChange={(e) => setValue("ply", e.target.value)} className={INPUT_CLASS}>
            <option value="">Select...</option>
            {plyOptions.map((ply) => <option key={ply} value={ply}>{ply} Ply</option>)}
          </select>
        </div>
        {visibleLayers.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">Select the ply to enter the GSM of each paper layer.</p>
        ) : (
          <div className="mt-3 grid grid-cols-[minmax(90px,1fr)_minmax(0,1fr)_minmax(0,1fr)] items-center gap-2 sm:max-w-xl">
            <span className="text-sm font-bold text-black">Layer</span>
            <span className="text-sm font-bold text-black">GSM</span>
            <span className="text-sm font-bold text-black">BF</span>
            {visibleLayers.map((layer) => (
              <React.Fragment key={layer.gsm}>
                <span className="font-bold text-black">{layer.label}</span>
                <input type="number" min={0} step="any" aria-label={`${layer.label} GSM`} value={values[layer.gsm]} onChange={(e) => setValue(layer.gsm, e.target.value)} className={INPUT_CLASS} />
                <input type="number" min={0} step="any" aria-label={`${layer.label} BF`} value={values[layer.bf]} onChange={(e) => setValue(layer.bf, e.target.value)} className={INPUT_CLASS} />
              </React.Fragment>
            ))}
          </div>
        )}
      </fieldset>

      <fieldset>
        <legend className="mb-2 font-black uppercase text-black">Other Details</legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">{OTHER_FIELDS.map(renderField)}</div>
      </fieldset>

      {error ? <p role="alert" className="font-bold text-red-700">{error}</p> : null}
      <div className="flex items-center space-x-3">
        <button type="submit" disabled={saving} className="flex min-w-[100px] items-center justify-center rounded bg-emerald-600 px-6 py-2 font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50">
          {saving ? <Spinner size={20} className="text-white" /> : "Submit"}
        </button>
        <button type="button" onClick={onCancel} disabled={saving} className="rounded border-2 border-black bg-white px-6 py-2 font-bold text-black transition hover:bg-slate-100 disabled:opacity-50">
          Cancel
        </button>
      </div>
    </form>
  );
}

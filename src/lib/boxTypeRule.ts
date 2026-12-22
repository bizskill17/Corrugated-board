import type { Setting } from "../types";

/** Settings > Box Type for Production Planning. Optional unless it is explicitly set to "Yes". */
export function isBoxTypeMandatory(setting?: Setting | null) {
  return String(setting?.boxTypeMandatory || "").trim().toLowerCase() === "yes";
}

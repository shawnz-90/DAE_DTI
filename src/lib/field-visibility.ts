import type { FlatRow, Value } from "./mapping-engine";

export type FieldVisibilityRule = { target: string; label: string; destinations: number[] | null; origins: number[] | null; explanation: string };
export const optionalDocumentFields = [
  { key: "EXPORT_COUNTRY_DESTINATION", target: "/SubmittedDraftOfEADESAD/ExportCountryDestination", label: "Pays de destination à l’exportation" },
  { key: "DISPATCHIMPORTOFFICE", target: "/SubmittedDraftOfEADESAD/Dispatchimportoffice", label: "Bureau de douane d’importation" },
  { key: "COMPLEMENT_CONSIGNEE_TRADER", target: "/SubmittedDraftOfEADESAD/ComplementConsigneeTrader", label: "Informations du destinataire exonéré" },
  { key: "DELIVERY_PLACE_CUSTOMS_OFFICE", target: "/SubmittedDraftOfEADESAD/DeliveryPlaceCustomsOffice", label: "Bureau de douane d’exportation" },
] as const;
export function isFieldVisible(target: string, document: FlatRow, rules: FieldVisibilityRule[]) {
  const destination = Number(document.MOVEMENT_DESTINATION_TYPE_CODE);
  const origin = Number(document.ORIGIN_TYPE_CODE);
  return rules.filter((rule) => target === rule.target || target.startsWith(`${rule.target}/`)).every((rule) => (!rule.destinations || rule.destinations.includes(destination)) && (!rule.origins || rule.origins.includes(origin)));
}

export function applyFieldVisibility(output: Value, document: FlatRow, rules: FieldVisibilityRule[]): Value {
  const result = structuredClone(output);
  for (const rule of rules) {
    if (isFieldVisible(rule.target, document, rules)) continue;
    const parts = rule.target.split("/").filter(Boolean);
    let parent = result;
    for (const part of parts.slice(0, -1)) {
      if (!parent || typeof parent !== "object" || Array.isArray(parent)) { parent = null; break; }
      parent = parent[part];
    }
    if (parent && typeof parent === "object" && !Array.isArray(parent)) delete parent[parts.at(-1)!];
  }
  return result;
}

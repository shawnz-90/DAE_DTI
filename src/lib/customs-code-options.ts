import type { Value, Source, Rule } from "./mapping-engine";

type CodeOption = { value: number; label: string; disabled?: boolean };
type CodeField = { label: string; options: CodeOption[]; nullable?: boolean; readOnly?: boolean };
const transportArrangers: CodeOption[] = [
  { value: 1, label: "1 — Expéditeur" }, { value: 2, label: "2 — Destinataire" },
  { value: 3, label: "3 — Propriétaire des produits" }, { value: 4, label: "4 — Autre" },
];
// Fixed protocol codes. Business visibility rules remain in SQLite.
export const customsCodeFields: Record<string, CodeField> = {
  OriginTypeCode: { label: "Type d’origine", options: [
    { value: 1, label: "1 — Entrepôt fiscal" },
  ] },
  SubmissionMessageType: { label: "Type de déclaration", readOnly: true, options: [
    { value: 1, label: "1 — DAE" }, { value: 3, label: "3 — DAES", disabled: true },
  ] },
  DeferredSubmissionFlag: { label: "Déclaration différée", options: [
    { value: 0, label: "0 — Non · Déclaration normale" }, { value: 1, label: "1 — Oui · Régularisation après procédure de secours" },
  ] },
  TransportArrangement: { label: "Organisation du transport", options: transportArrangers },
  ChangedTransportArrangement: { label: "Organisation modifiée du transport", nullable: true, options: transportArrangers },
  TransportModeCode: { label: "Mode de transport", options: [
    { value: 0, label: "0 — Autres" }, { value: 1, label: "1 — Transport maritime" },
    { value: 2, label: "2 — Transport ferroviaire" }, { value: 3, label: "3 — Transport routier" },
    { value: 4, label: "4 — Transport aérien" }, { value: 5, label: "5 — Envoi postal" },
    { value: 7, label: "7 — Installations de transport fixes" }, { value: 8, label: "8 — Navigation intérieure" },
  ] },
  TransportUnitCode: { label: "Unité de transport", options: [
    { value: 1, label: "1 — Conteneur" }, { value: 2, label: "2 — Véhicule" },
    { value: 3, label: "3 — Remorque" }, { value: 4, label: "4 — Tracteur" },
    { value: 5, label: "5 — Installations de transport fixes" },
  ] },
  FiscalMarkUsedFlag: { label: "Marque fiscale utilisée", options: [
    { value: 0, label: "0 — Non" }, { value: 1, label: "1 — Oui" },
  ] },
  WineProductCategory: { label: "Catégorie de vin", options: [
    { value: 1, label: "1 — Vin sans AOP/IGP" }, { value: 2, label: "2 — Vin de cépage sans AOP/IGP" },
    { value: 3, label: "3 — Vin avec AOP/IGP" }, { value: 4, label: "4 — Vin importé" }, { value: 5, label: "5 — Autre" },
  ] },
  GuarantorTypeCode: { label: "Type de garant", options: [
    { value: 1, label: "1 — Expéditeur" }, { value: 2, label: "2 — Transporteur" },
    { value: 3, label: "3 — Propriétaire des produits" }, { value: 4, label: "4 — Destinataire" },
    { value: 5, label: "5 — Absence de garantie prévue par la réglementation" },
  ] },
};

export function codeFieldFor(target?: string) { return target ? customsCodeFields[target.split("/").at(-1)!] : undefined; }
export function selectedCodeValue(code: number | undefined, type: string): Value {
  return code === undefined ? null : type === "string" ? String(code) : code;
}

export function validateCodeChanges(source: Source, previous: Source, rules: Rule[]) {
  for (const rule of rules) {
    const field = codeFieldFor(rule.target);
    if (!field) continue;
    const key = rule.source.slice(9);
    const rows = rule.source.startsWith("articles.") ? source.articles : [source.document];
    const previousRows = rule.source.startsWith("articles.") ? previous.articles : [previous.document];
    rows.forEach((row, index) => {
      const value = row[key];
      if (value === previousRows[index]?.[key]) return;
      if (field.readOnly) throw new Error("Le type de déclaration ne peut pas être modifié dans ce formulaire DAE.");
      if (field.nullable && value === null) return;
      if (!["number", "string"].includes(typeof value) || String(value).trim() === "" || !field.options.some((option) => option.value === Number(value) && !option.disabled)) throw new Error(`Valeur invalide : ${field.label}.`);
      if (rule.target.endsWith("/OriginTypeCode") && Number(source.document.SUBMISSION_SUBMISSION_MESSAGE_TYPE) === 1 && Number(value) === 3) throw new Error("L’origine en droits acquittés est réservée aux DAES.");
    });
  }
}

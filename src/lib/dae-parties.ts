import type { FlatRow } from "./mapping-engine";
export type OperationType = "ACHAT" | "VENTE";
export type PartyTarget = "dispatch" | "recipient" | "delivery";
export const partyDefinitions = [
  { prefix: "SENDER", group: "Expéditeur", target: "ConsignorTrader", numberKey: "EXCISE_NUMBER", numberTarget: "TraderExciseNumber" },
  { prefix: "DISPATCH", group: "Lieu d’expédition", target: "PlaceOfDispatchTrader", numberKey: "REFERENCE_OF_TAX_WAREHOUSE", numberTarget: "ReferenceOfTaxWarehouse" },
  { prefix: "RECIPIENT", group: "Destinataire", target: "ConsigneeTrader", numberKey: "TRADERID", numberTarget: "Traderid" },
  { prefix: "DELIVERY", group: "Lieu de livraison", target: "DeliveryPlaceTrader", numberKey: "TRADERID", numberTarget: "Traderid" },
] as const;
export const addressFields = [
  { key: "NAME", target: "TraderName", label: "Nom" },
  { key: "STREET_NAME", target: "StreetName", label: "Adresse" },
  { key: "POSTCODE", target: "Postcode", label: "Code postal" },
  { key: "CITY", target: "City", label: "Ville" },
  { key: "COUNTRY", target: "Country", label: "Pays" },
] as const;
export function createPartyDocument(original: FlatRow, defaults: FlatRow, operation: OperationType): FlatRow {
  const document = { ...original };
  for (const party of partyDefinitions) {
    const source = party.prefix === "SENDER" || (party.prefix === "DISPATCH" && operation === "VENTE") ? defaults : original;
    const sourcePrefix = operation === "ACHAT" && party.prefix === "RECIPIENT" ? "SENDER" : operation === "ACHAT" && party.prefix === "DELIVERY" ? "DISPATCH" : party.prefix;
    const actualSource = operation === "ACHAT" && ["RECIPIENT", "DELIVERY"].includes(party.prefix) ? defaults : source;
    const sourceNumber = sourcePrefix === "SENDER" ? "EXCISE_NUMBER" : sourcePrefix === "DISPATCH" ? "REFERENCE_OF_TAX_WAREHOUSE" : "TRADERID";
    document[`${party.prefix}_${party.numberKey}`] = actualSource[`${sourcePrefix}_${sourceNumber}`] ?? "";
    for (const field of addressFields) document[`${party.prefix}_${field.key}`] = actualSource[`${sourcePrefix}_${field.key}`] ?? "";
  }
  document.CUSTOMS_REFERENCE_NUMBER = defaults.CUSTOMS_REFERENCE_NUMBER;
  return document;
}

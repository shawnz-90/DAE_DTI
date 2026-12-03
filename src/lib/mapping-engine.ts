export type Value = null | string | number | boolean | Value[] | { [key: string]: Value };
export type FlatRow = Record<string, Value>;
export type Rule = { target: string; source: string; type: string };
export type Source = { document: FlatRow; articles: FlatRow[] };
export type Definition = { structure: Value; rules: Rule[]; optionalArticleTargets?: string[] };

export const articlesPath = "/SubmittedDraftOfEADESAD/BodyEadEsad";
const escape = (key: string) => key.replaceAll("~", "~0").replaceAll("/", "~1");
export const legacyFieldName = (path: string[]) => path.map((part) => part.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase()).join(".");
const snake = (key: string) => key.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toUpperCase();
const groups: Record<string, [string, string]> = {
  DocumentCertificate: ["CERTIFICATE", "Attestation"], MovementGuarantee: ["GUARANTEE", "Garantie"],
  PlaceOfDispatchTrader: ["DISPATCH", "Lieu d’expédition"], FirstTransporterTrader: ["CARRIER", "Transporteur"],
  DeliveryPlaceTrader: ["DELIVERY", "Lieu de livraison"], ConsignorTrader: ["SENDER", "Expéditeur"],
  ConsigneeTrader: ["RECIPIENT", "Destinataire"], CompetentAuthorityDispatchOffice: ["CUSTOMS", "Bureau de douane"],
  TransportDetails: ["TRANSPORT", "Transport"], TransportMode: ["MODE", "Transport"], HeaderEadEsad: ["MOVEMENT", "Mouvement"],
  Attributes: ["SUBMISSION", "Déclaration"], EadEsad: ["ORDER", "Commande"], BodyEadEsad: ["ARTICLE", "Articles"],
};
const labels: Record<string, string> = {
  DraftName: "Référence de la commande", DocumentDescription: "Texte de l’attestation", ReferenceOfDocument: "Référence de l’attestation",
  GuarantorTypeCode: "Type de garant", TraderName: "Nom", ReferenceOfTaxWarehouse: "Entrepôt fiscal", City: "Ville", Postcode: "Code postal", StreetName: "Adresse", Traderid: "Numéro d’accise", TraderExciseNumber: "Numéro d’accise", Country: "Pays",
  ComplementaryInformation: "Informations complémentaires", SealInformation: "Informations sur les scellés", TransportUnitCode: "Unité de transport", IdentityOfTransportUnits: "Identification du transport", TransportModeCode: "Mode de transport",
  DestinationTypeCode: "Type de destination", JourneyTime: "Durée du trajet", TransportArrangement: "Organisation du transport", ChangedTransportArrangement: "Organisation modifiée",
  AlcoholicStrengthByVolumeInPercentage: "Titre alcoométrique (%)", BrandNameOfProducts: "Marque", DesignationOfOrigin: "Appellation", IndependentSmallProducersDeclaration: "Déclaration petit producteur", FiscalMarkUsedFlag: "Marque fiscale utilisée", CodeCompl: "Code complémentaire", Quantity: "Quantité", BodyRecordUniqueReference: "N° de ligne", CommercialDescription: "Description commerciale", ExciseProductCode: "Code produit d’accise", FiscalMark: "Marque fiscale", CnCode: "Code NC", OtherInformation: "Autres informations", WineProductCategory: "Catégorie de vin", KindOfPackages: "Type d’emballage", NumberOfPackages: "Nombre de colis", MaturationPeriodOrAgeOfProducts: "Âge / maturation", GrossMass: "Masse brute", NetMass: "Masse nette",
  ReferenceNumber: "Référence du bureau", SubmissionMessageType: "Type de déclaration", DeferredSubmissionFlag: "Déclaration différée", DateOfDispatch: "Date d’expédition", InvoiceDate: "Date de facture", InvoiceNumber: "N° de facture", LocalReferenceNumber: "Référence locale", OriginTypeCode: "Type d’origine", TimeOfDispatch: "Heure d’expédition", DeliveryPlaceCustomsOffice: "Bureau de livraison", ExciseMovementEad: "Mouvement d’accise",
};

export function describeTarget(target: string) {
  const parts = target.split("/").filter(Boolean);
  const group = groups[parts[1]]?.[1] ?? "Commande";
  const last = parts.at(-1) ?? "";
  const parent = parts.at(-2) ?? "";
  const label = last === "__language" ? `Langue · ${labels[parent] ?? parent}` : labels[last === "_content_" ? parent : last] ?? last;
  return { group, label };
}

function fieldName(path: string[]) {
  const last = path.at(-1)!;
  const parent = path.at(-2)!;
  if (last === "DraftName") return "ORDER_NUMBER";
  if (path.includes("DocumentCertificate")) {
    if (parent === "DocumentDescription") return last === "__language" ? "LANGUAGE" : "CERTIFICATE_TEXT";
    return last === "__language" ? "REFERENCE_LANGUAGE" : "CERTIFICATE_NUMBER";
  }
  const leaf = last === "__language" ? `${snake(parent)}_LANGUAGE` : snake(last === "_content_" ? parent : last);
  const group = groups[path[1]]?.[0];
  if (!group || group === "ORDER") return leaf;
  return `${group}_${leaf.replace(/^TRADER_/, "")}`;
}

export function createFixture(sample: Value): { source: Source; definition: Definition } {
  const source: Source = { document: {}, articles: [] };
  const rules: Rule[] = [];
  function walk(value: Value, target: string, parts: string[], row: FlatRow, scope: string, register: boolean): Value {
    if (target === articlesPath && Array.isArray(value)) {
      let itemStructure: Value = null;
      value.forEach((item, index) => {
        const article: FlatRow = {};
        const structure = walk(item, `${target}/*`, [], article, "articles", index === 0);
        source.articles.push(article);
        if (index === 0) itemStructure = structure;
      });
      return [itemStructure];
    }
    if (Array.isArray(value)) return value.map((item, index) => walk(item, `${target}/${index}`, [...parts, String(index)], row, scope, register));
    if (value !== null && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, walk(child, `${target}/${escape(key)}`, [...parts, key], row, scope, register)]));
    const field = fieldName(parts);
    if (Object.hasOwn(row, field)) throw new Error(`Nom de champ source ambigu : ${field}`);
    row[field] = value;
    if (register) rules.push({ target, source: `${scope}.${field}`, type: value === null ? "null" : typeof value });
    return null;
  }
  const structure = walk(sample, "", [], source.document, "document", true);
  const optionalArticleTargets = rules.filter((rule) => rule.source.startsWith("articles.") && source.articles.some((row) => !Object.hasOwn(row, rule.source.slice(9)))).map((rule) => rule.target);
  return { source, definition: { structure, rules, optionalArticleTargets } };
}

export function generate(definition: Definition, source: Source, rules: Rule[]): Value {
  if (rules.length !== definition.rules.length) throw new Error("La liste des champs est incomplète.");
  const byTarget = new Map(rules.map((rule) => [rule.target, rule]));
  if (byTarget.size !== rules.length) throw new Error("Un champ cible est présent plusieurs fois.");
  for (const expected of definition.rules) {
    const rule = byTarget.get(expected.target);
    if (!rule || rule.type !== expected.type) throw new Error(`Correspondance invalide : ${expected.target}`);
    const scope = expected.target.startsWith(`${articlesPath}/*/`) ? "articles." : "document.";
    if (!rule.source.startsWith(scope)) throw new Error(`Source incompatible : ${expected.target}`);
  }
  function walk(value: Value, target: string, article?: FlatRow): Value {
    if (target === articlesPath && Array.isArray(value)) return source.articles.map((row) => walk(value[0], `${target}/*`, row));
    if (Array.isArray(value)) return value.map((child, index) => walk(child, `${target}/${index}`, article));
    if (value !== null && typeof value === "object") return Object.fromEntries(Object.entries(value).filter(([key]) => {
      const childTarget = `${target}/${escape(key)}`;
      const rule = byTarget.get(childTarget);
      return !(article && rule && definition.optionalArticleTargets?.includes(childTarget) && !Object.hasOwn(article, rule.source.slice(9)));
    }).map(([key, child]) => [key, walk(child, `${target}/${escape(key)}`, article)]));
    const rule = byTarget.get(target);
    if (!rule) throw new Error(`Correspondance manquante : ${target}`);
    const isArticle = rule.source.startsWith("articles.");
    const row = isArticle ? article : source.document;
    const key = rule.source.slice(9);
    if (!row || !Object.hasOwn(row, key)) throw new Error(`Champ source introuvable : ${rule.source}`);
    const result = row[key];
    const type = result === null ? "null" : typeof result;
    if (rule.type !== "null" && type !== rule.type && !(result === null && target.endsWith("/ChangedTransportArrangement"))) throw new Error(`Type incompatible pour ${target} : ${type} au lieu de ${rule.type}.`);
    return result;
  }
  return walk(definition.structure, "");
}

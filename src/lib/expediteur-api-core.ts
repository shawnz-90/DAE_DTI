export const senderFields = [
  { key: "DISPATCH_NAME", label: "Nom du lieu d’expédition", fallback: "lieuSeed.raisonSociale" },
  { key: "DISPATCH_STREET_NAME", label: "Adresse", fallback: "lieuSeed.numeroVoie + lieuSeed.nomVoie" },
  { key: "DISPATCH_POSTCODE", label: "Code postal", fallback: "lieuSeed.codePostal" },
  { key: "DISPATCH_CITY", label: "Ville", fallback: "lieuSeed.commune" },
  { key: "DISPATCH_COUNTRY", label: "Pays", fallback: "lieuSeed.codePays" },
  { key: "DISPATCH_REFERENCE_OF_TAX_WAREHOUSE", label: "Numéro d’accise du lieu choisi", fallback: "numero" },
  { key: "CUSTOMS_REFERENCE_NUMBER", label: "Bureau de rattachement", fallback: "bureauRattachement.codeUE" },
] as const;
export type ApiConfig = {
  enabled: boolean; urlTemplate: string; referenceNumber: string; timeoutMs: number; resultsPath: string;
  authMode: "none" | "bearer" | "cookie"; credentialEnv: string;
  fields: Record<string, string>;
};
export type SenderCandidate = { id: string; values: Record<string, string> };
export const defaultApiConfig: ApiConfig = {
  enabled: true,
  urlTemplate: "https://www.douane.gouv.fr/gamma2-web/gamma2-service/api/referentiel/lieux-expediteur/{exciseNumber}",
  referenceNumber: "FR001117E0337", timeoutMs: 10000, resultsPath: "entreposage", authMode: "cookie", credentialEnv: "GAMMA_API_COOKIE",
  fields: Object.fromEntries(senderFields.map((field) => [field.key, field.fallback])),
};
export function validateConfig(input: unknown): ApiConfig {
  if (!input || typeof input !== "object") throw new Error("Configuration invalide.");
  const config = input as ApiConfig;
  if (typeof config.referenceNumber !== "string" || !/^[A-Z]{2}[A-Z0-9]{5,18}$/.test(config.referenceNumber)) throw new Error("Numéro d’accise de référence invalide.");
  if (typeof config.enabled !== "boolean" || typeof config.urlTemplate !== "string" || config.urlTemplate.split("{exciseNumber}").length !== 2) throw new Error("L’URL doit contenir une seule variable {exciseNumber}.");
  const url = new URL(config.urlTemplate.replace("{exciseNumber}", "FR001117E0337"));
  if (url.protocol !== "https:" || url.username || url.password || url.hash || url.search) throw new Error("Utilisez une URL HTTPS sans identifiants ni paramètres de requête.");
  if (!Number.isInteger(config.timeoutMs) || config.timeoutMs < 1000 || config.timeoutMs > 30000) throw new Error("Le délai doit être compris entre 1 000 et 30 000 ms.");
  if (!["none", "bearer", "cookie"].includes(config.authMode) || typeof config.credentialEnv !== "string" || !/^[A-Z][A-Z0-9_]{0,79}$/.test(config.credentialEnv)) throw new Error("Paramètres d’authentification invalides.");
  if (typeof config.resultsPath !== "string" || config.resultsPath.length > 300 || !config.fields || typeof config.fields !== "object") throw new Error("Chemin des résultats invalide.");
  const fields: Record<string, string> = {};
  for (const { key } of senderFields) {
    const path = config.fields[key];
    if (typeof path !== "string" || path.length > 500) throw new Error(`Correspondance invalide : ${key}`);
    fields[key] = path.trim();
  }
  if (!fields.DISPATCH_NAME) throw new Error("La correspondance du nom du lieu d’expédition est obligatoire.");
  return { enabled: config.enabled, urlTemplate: config.urlTemplate.trim(), referenceNumber: config.referenceNumber, timeoutMs: config.timeoutMs, resultsPath: config.resultsPath.trim(), authMode: config.authMode, credentialEnv: config.credentialEnv, fields };
}
function atPath(value: unknown, path: string): unknown {
  if (!path) return value;
  for (const key of path.split(".")) {
    if (["__proto__", "prototype", "constructor"].includes(key) || !value || typeof value !== "object" || !Object.hasOwn(value, key)) return undefined;
    value = (value as Record<string, unknown>)[key];
  }
  return value;
}
export function normalizeSenders(payload: unknown, config: ApiConfig, exciseNumber: string): SenderCandidate[] {
  if (!/^[A-Z]{2}[A-Z0-9]{5,18}$/.test(exciseNumber)) throw new Error("Numéro d’accise de recherche invalide.");
  const container = atPath(payload, config.resultsPath);
  if (container === undefined || container === null) throw new Error("Chemin de résultats introuvable. Vérifiez la configuration de l’API.");
  const rows = Array.isArray(container) ? container : typeof container === "object" ? [container] : null;
  if (!rows) throw new Error("La réponse ne contient pas une liste d’expéditeurs.");
  if (rows.length > 500) throw new Error("La réponse contient trop de résultats.");
  return rows.map((row, index) => {
    if (!row || typeof row !== "object" || Array.isArray(row)) throw new Error("Un résultat de l’API est invalide.");
    const values: Record<string, string> = {};
    for (const { key } of senderFields) {
      for (const alternative of config.fields[key].split("|").filter(Boolean)) {
        const value = alternative.includes("+") ? alternative.split("+").map((path) => atPath(row, path.trim())).filter((part) => typeof part === "string" || typeof part === "number").map(String).filter((part) => part.trim()).join(" ") : atPath(row, alternative.trim());
        if (typeof value === "string" && value.trim()) { values[key] = value; break; }
        if (typeof value === "number" && Number.isFinite(value)) { values[key] = String(value); break; }
      }
    }
    if (!values.DISPATCH_NAME) throw new Error("Le nom du lieu d’expédition est introuvable. Vérifiez les correspondances de l’API.");
    if (!values.DISPATCH_REFERENCE_OF_TAX_WAREHOUSE) throw new Error("Le numéro d’accise est absent du résultat API. Vérifiez les correspondances.");
    return { id: String(index), values };
  });
}

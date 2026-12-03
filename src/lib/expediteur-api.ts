import "server-only";
import { getDatabase } from "./db";
import { defaultApiConfig, normalizeSenders, validateConfig, type ApiConfig } from "./expediteur-api-core";
import { decryptSecret, encryptSecret } from "./api-secrets";
import { rememberSenders } from "./sender-results";
import { ApiRequestError, safeApiMessage } from "./api-request-error";

function store() {
  const db = getDatabase();
  db.exec("CREATE TABLE IF NOT EXISTS api_settings (id TEXT PRIMARY KEY, config TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL, cookie_ciphertext TEXT)");
  const columns = db.prepare("PRAGMA table_info(api_settings)").all() as { name: string }[];
  if (!columns.some((column) => column.name === "cookie_ciphertext")) db.exec("ALTER TABLE api_settings ADD COLUMN cookie_ciphertext TEXT");
  db.prepare("INSERT OR IGNORE INTO api_settings(id, config, version, updated_at) VALUES ('expediteur', ?, 1, ?)").run(JSON.stringify(defaultApiConfig), new Date().toISOString());
  return db;
}
export function getApiSettings() {
  const row = store().prepare("SELECT config, version, updated_at, cookie_ciphertext IS NOT NULL AS has_cookie FROM api_settings WHERE id = 'expediteur'").get() as { config: string; version: number; updated_at: string; has_cookie: number };
  const config = JSON.parse(row.config) as ApiConfig;
  if (config.fields.DISPATCH_COUNTRY === undefined) {
    store().prepare("UPDATE api_settings SET config = ?, version = version + 1 WHERE id = 'expediteur'").run(JSON.stringify({ ...config, fields: { ...config.fields, DISPATCH_COUNTRY: "lieuSeed.codePays" } }));
    return getApiSettings();
  }
  if (config.fields.SENDER_NAME !== undefined && config.fields.SENDER_NAME !== "TraderName|raisonSociale|nom") {
    const aliases: Record<string, string> = { DISPATCH_NAME: "SENDER_NAME", DISPATCH_STREET_NAME: "SENDER_STREET_NAME", DISPATCH_POSTCODE: "SENDER_POSTCODE", DISPATCH_CITY: "SENDER_CITY", DISPATCH_REFERENCE_OF_TAX_WAREHOUSE: "SENDER_EXCISE_NUMBER", CUSTOMS_REFERENCE_NUMBER: "CUSTOMS_REFERENCE_NUMBER" };
    const fields = Object.fromEntries(Object.entries(aliases).map(([target, old]) => [target, config.fields[target] ?? config.fields[old] ?? defaultApiConfig.fields[target]]));
    store().prepare("UPDATE api_settings SET config = ?, version = version + 1 WHERE id = 'expediteur'").run(JSON.stringify({ ...config, fields }));
    return getApiSettings();
  }
  if (!config.referenceNumber || config.fields.SENDER_NAME === "TraderName|raisonSociale|nom") {
    const previousDefaults: Record<string, string> = {
      SENDER_NAME: "TraderName|raisonSociale|nom", SENDER_STREET_NAME: "StreetName|adresse|adresse.rue",
      SENDER_POSTCODE: "Postcode|codePostal|adresse.codePostal", SENDER_CITY: "City|ville|commune|adresse.ville",
      SENDER_COUNTRY: "Country|pays|adresse.pays", SENDER_EXCISE_NUMBER: "TraderExciseNumber|Traderid|numeroAccise",
    };
    const aliases: Record<string, string> = { DISPATCH_NAME: "SENDER_NAME", DISPATCH_STREET_NAME: "SENDER_STREET_NAME", DISPATCH_POSTCODE: "SENDER_POSTCODE", DISPATCH_CITY: "SENDER_CITY", DISPATCH_REFERENCE_OF_TAX_WAREHOUSE: "SENDER_EXCISE_NUMBER" };
    const fields = { ...defaultApiConfig.fields };
    for (const [target, old] of Object.entries(aliases)) if (config.fields[old] && config.fields[old] !== previousDefaults[old]) fields[target] = config.fields[old];
    const migrated = { ...defaultApiConfig, ...config, referenceNumber: defaultApiConfig.referenceNumber, resultsPath: config.resultsPath || "entreposage", authMode: config.authMode === "none" ? "cookie" : config.authMode, credentialEnv: config.credentialEnv === "GAMMA_API_CREDENTIAL" ? "GAMMA_API_COOKIE" : config.credentialEnv, fields };
    store().prepare("UPDATE api_settings SET config = ?, version = version + 1 WHERE id = 'expediteur'").run(JSON.stringify(migrated));
    return getApiSettings();
  }
  return { config, version: row.version, updatedAt: row.updated_at, cookieConfigured: Boolean(row.has_cookie), credentialConfigured: config.authMode === "none" || (config.authMode === "cookie" && Boolean(row.has_cookie)) || Boolean(process.env[config.credentialEnv]) };
}
export function saveApiSettings(config: unknown, version: number, cookie?: string, clearCookie = false) {
  const parsed = validateConfig(config);
  if (cookie !== undefined && (typeof cookie !== "string" || cookie.length > 16000 || /[\r\n]/.test(cookie))) throw new Error("Cookie invalide. Collez uniquement la valeur de l’en-tête Cookie sur une ligne.");
  const value = cookie?.trim();
  if (value?.toLowerCase().startsWith("cookie:")) throw new Error("Collez la valeur du cookie sans le préfixe « Cookie: ».");
  if (value && !value.includes("=")) throw new Error("Le cookie doit contenir des paires nom=valeur.");
  const db = store();
  const result = db.transaction(() => {
    const result = db.prepare("UPDATE api_settings SET config = ?, version = version + 1, updated_at = ? WHERE id = 'expediteur' AND version = ?").run(JSON.stringify(parsed), new Date().toISOString(), version);
    if (result.changes) {
      if (clearCookie) db.prepare("UPDATE api_settings SET cookie_ciphertext = NULL WHERE id = 'expediteur'").run();
      else if (value) db.prepare("UPDATE api_settings SET cookie_ciphertext = ? WHERE id = 'expediteur'").run(encryptSecret(value));
    }
    return result;
  })();
  if (!result.changes) throw new Error("Les paramètres ont changé. Rechargez la page avant de réessayer.");
  return getApiSettings();
}
export async function lookupSenders(requestedNumber?: string) {
  const { config } = getApiSettings();
  const exciseNumber = requestedNumber || config.referenceNumber;
  if (!/^[A-Z]{2}[A-Z0-9]{5,18}$/.test(exciseNumber)) throw new Error("Numéro d’accise invalide.");
  if (!config.enabled) return { candidates: [], disabled: true, referenceNumber: exciseNumber };
  const requestUrl = config.urlTemplate.replace("{exciseNumber}", encodeURIComponent(exciseNumber));
  const secrets: string[] = [];
  const headers: Record<string, string> = { Accept: "application/json" };
  if (config.authMode !== "none") {
    const stored = config.authMode === "cookie" ? store().prepare("SELECT cookie_ciphertext FROM api_settings WHERE id = 'expediteur'").get() as { cookie_ciphertext: string | null } : null;
    const credential = stored?.cookie_ciphertext ? decryptSecret(stored.cookie_ciphertext) : process.env[config.credentialEnv];
    if (!credential) throw new ApiRequestError("Cookie ou identifiant d’API non configuré. Vérifiez les paramètres API.", 503, requestUrl);
    if (/[\r\n]/.test(credential)) throw new Error("Identifiant d’API invalide.");
    headers[config.authMode === "bearer" ? "Authorization" : "Cookie"] = config.authMode === "bearer" ? `Bearer ${credential}` : credential;
    secrets.push(credential, ...credential.split(";").map((part) => part.slice(part.indexOf("=") + 1).trim()).filter((part) => part.length > 3));
  }
  let response: Response;
  try {
    response = await fetch(requestUrl, { headers, cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(config.timeoutMs) });
  } catch (error) {
    const timeout = error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name);
    throw new ApiRequestError(timeout ? "Le délai de réponse de l’API est dépassé." : "Connexion à l’API impossible.", timeout ? 504 : 502, requestUrl, undefined, error instanceof Error ? safeApiMessage(error.message, secrets) : undefined);
  }
  if ([301, 302, 303, 307, 308].includes(response.status)) throw new ApiRequestError("L’API redirige vers une autre page : une authentification peut être nécessaire.", 502, requestUrl, response.status);
  const length = Number(response.headers.get("content-length"));
  if (length > 2_000_000) throw new ApiRequestError("Réponse API trop volumineuse.", 502, requestUrl, response.status);
  const reader = response.body?.getReader();
  if (!reader) throw new ApiRequestError(`L’API a renvoyé HTTP ${response.status} sans contenu.`, response.status >= 400 ? response.status : 502, requestUrl, response.status);
  const chunks: Uint8Array[] = []; let size = 0;
  try {
    while (true) { const { done, value } = await reader.read(); if (done) break; size += value.byteLength; if (size > 2_000_000) throw new ApiRequestError("Réponse API trop volumineuse.", 502, requestUrl, response.status); chunks.push(value); }
  } catch (error) {
    if (error instanceof ApiRequestError) throw error;
    throw new ApiRequestError("Lecture de la réponse API impossible ou délai dépassé.", 504, requestUrl, response.status);
  } finally { await reader.cancel(); }
  const text = Buffer.concat(chunks).toString("utf8");
  let payload: unknown;
  try { payload = JSON.parse(text); } catch { /* Handle non-JSON error bodies below. */ }
  const html = /<\s*(?:!doctype|html|head|body)/i.test(text);
  const details = payload === undefined ? safeApiMessage(html ? text.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ?? "Réponse HTML reçue." : text, secrets) : safeApiMessage(payload, secrets);
  if (!response.ok) throw new ApiRequestError(`L’API douanière a renvoyé HTTP ${response.status}${[401, 403].includes(response.status) ? " : authentification refusée ou accès non autorisé" : ""}.`, response.status >= 400 ? response.status : 502, requestUrl, response.status, details);
  if (payload === undefined) throw new ApiRequestError(html ? "L’API renvoie une page HTML au lieu du JSON attendu (connexion ou URL à vérifier)." : "La réponse API n’est pas un JSON valide.", 502, requestUrl, response.status, details);
  let candidates;
  try { candidates = normalizeSenders(payload, config, exciseNumber); }
  catch (error) { throw new ApiRequestError(error instanceof Error ? error.message : "Format de réponse API inattendu.", 502, requestUrl, response.status, details); }
  return { candidates, lookupId: rememberSenders(exciseNumber, candidates), disabled: false, referenceNumber: exciseNumber, requestUrl, upstreamStatus: response.status };
}

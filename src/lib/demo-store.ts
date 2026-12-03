import "server-only";
import sample from "../../fixtures/DAE-A26000161.json";
import europeanSample from "../../fixtures/DAE_SELL_26001116_20261105_110915.json";
import { getDatabase } from "./db";
import { createFixture, generate, legacyFieldName, articlesPath, type Rule, type FlatRow, type Source, type Value } from "./mapping-engine";
import { selectedSender } from "./sender-results";
import { senderFields } from "./expediteur-api-core";
import { defaultDispatchDocument } from "./dispatch-settings";
import { getFieldVisibilityRules } from "./field-visibility-store";
import { applyFieldVisibility, optionalDocumentFields } from "./field-visibility";
import { createPartyDocument, partyDefinitions, addressFields, type OperationType, type PartyTarget } from "./dae-parties";
import { validateCodeChanges } from "./customs-code-options";

const fixture = createFixture(sample);
const sampleOrderId = "A26000161";
const europeanOrderId = "V26001116";
const europeanFixture = createFixture(europeanSample as unknown as Value);
const fixtureFor = (orderId: string) => orderId === europeanOrderId ? europeanFixture : fixture;
type PayloadRow = { payload: string };
type DraftRow = { operation_type: OperationType; id: number; order_id: string; payload: string; version: number; created_at: string; updated_at: string };

function store() {
  const db = getDatabase();
  db.exec(`
    CREATE TABLE IF NOT EXISTS source_orders (id TEXT PRIMARY KEY, payload TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS source_order_articles (order_id TEXT NOT NULL REFERENCES source_orders(id), position INTEGER NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(order_id, position));
    CREATE TABLE IF NOT EXISTS dae_drafts (id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL REFERENCES source_orders(id), payload TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS dae_articles (dae_id INTEGER NOT NULL REFERENCES dae_drafts(id), position INTEGER NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(dae_id, position));
    CREATE TABLE IF NOT EXISTS mapping_profiles (id TEXT PRIMARY KEY, rules TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS json_exports (id INTEGER PRIMARY KEY AUTOINCREMENT, document_id TEXT NOT NULL, mapping_version INTEGER NOT NULL, payload TEXT NOT NULL, created_at TEXT NOT NULL, dae_id INTEGER);
    CREATE TABLE IF NOT EXISTS app_migrations (name TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS dae_revision_backups (dae_id INTEGER NOT NULL, reason TEXT NOT NULL, payload TEXT NOT NULL, version INTEGER NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(dae_id, reason));
  `);
  db.transaction(() => {
    const columns = db.prepare("PRAGMA table_info(json_exports)").all() as { name: string }[];
    const draftColumns = db.prepare("PRAGMA table_info(dae_drafts)").all() as { name: string }[];
    if (!draftColumns.some((column) => column.name === "operation_type")) db.exec("ALTER TABLE dae_drafts ADD COLUMN operation_type TEXT NOT NULL DEFAULT 'VENTE' CHECK(operation_type IN ('ACHAT', 'VENTE'))");
    if (!columns.some((column) => column.name === "dae_id")) db.exec("ALTER TABLE json_exports ADD COLUMN dae_id INTEGER");
    if (!db.prepare("SELECT id FROM source_orders WHERE id = ?").get(sampleOrderId)) {
      db.prepare("INSERT INTO source_orders VALUES (?, ?)").run(sampleOrderId, JSON.stringify(fixture.source.document));
      const insert = db.prepare("INSERT INTO source_order_articles VALUES (?, ?, ?)");
      fixture.source.articles.forEach((row, index) => insert.run(sampleOrderId, index, JSON.stringify(row)));
    }
    db.prepare("INSERT OR IGNORE INTO mapping_profiles VALUES (?, ?, 1, ?)").run(sampleOrderId, JSON.stringify(fixture.definition.rules), new Date().toISOString());
    if (!db.prepare("SELECT id FROM source_orders WHERE id = ?").get(europeanOrderId)) {
      db.prepare("INSERT INTO source_orders VALUES (?, ?)").run(europeanOrderId, JSON.stringify(europeanFixture.source.document));
      const insert = db.prepare("INSERT INTO source_order_articles VALUES (?, ?, ?)");
      europeanFixture.source.articles.forEach((row, index) => insert.run(europeanOrderId, index, JSON.stringify(row)));
    }
    db.prepare("INSERT OR IGNORE INTO mapping_profiles VALUES (?, ?, 1, ?)").run(europeanOrderId, JSON.stringify(europeanFixture.definition.rules), new Date().toISOString());
    if (!db.prepare("SELECT name FROM app_migrations WHERE name = 'split-order-dae-v1'").get()) {
      const aliases = new Map(fixture.definition.rules.map((rule) => {
        const article = rule.target.startsWith(`${articlesPath}/*/`);
        const parts = rule.target.split("/").filter(Boolean).slice(article ? 3 : 0);
        return [`${article ? "articles" : "document"}.${legacyFieldName(parts)}`, rule.source];
      }));
      const rename = (payload: string, scope: string) => JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(payload)).map(([key, value]) => [(aliases.get(`${scope}.${key}`) ?? `${scope}.${key}`).slice(9), value])));
      const legacy = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'demo_documents'").get();
      if (legacy) {
        const existing = db.prepare("SELECT payload FROM demo_documents WHERE id = ?").get(sampleOrderId) as PayloadRow | undefined;
        if (existing) {
          const now = new Date().toISOString();
          const result = db.prepare("INSERT INTO dae_drafts(order_id, payload, created_at, updated_at) VALUES (?, ?, ?, ?)").run(sampleOrderId, rename(existing.payload, "document"), now, now);
          const rows = db.prepare("SELECT position, payload FROM demo_articles WHERE document_id = ? ORDER BY position").all(sampleOrderId) as { position: number; payload: string }[];
          for (const row of rows) db.prepare("INSERT INTO dae_articles VALUES (?, ?, ?)").run(result.lastInsertRowid, row.position, rename(row.payload, "articles"));
          db.prepare("UPDATE json_exports SET dae_id = ? WHERE document_id = ? AND dae_id IS NULL").run(result.lastInsertRowid, sampleOrderId);
        }
      }
      const profile = db.prepare("SELECT rules FROM mapping_profiles WHERE id = ?").get(sampleOrderId) as { rules: string };
      const original = JSON.parse(profile.rules) as Rule[];
      const rules = original.map((rule) => ({ ...rule, source: aliases.get(rule.source) ?? rule.source }));
      if (JSON.stringify(rules) !== JSON.stringify(original)) db.prepare("UPDATE mapping_profiles SET rules = ?, version = version + 1, updated_at = ? WHERE id = ?").run(JSON.stringify(rules), new Date().toISOString(), sampleOrderId);
      db.prepare("INSERT INTO app_migrations VALUES ('split-order-dae-v1')").run();
    }
    if (!db.prepare("SELECT name FROM app_migrations WHERE name = 'dispatch-api-only-v1'").get()) {
      const rows = db.prepare("SELECT d.id, d.payload, d.version, o.payload AS original FROM dae_drafts d JOIN source_orders o ON o.id = d.order_id").all() as { id: number; payload: string; version: number; original: string }[];
      for (const row of rows) {
        const document = JSON.parse(row.payload) as FlatRow;
        const original = JSON.parse(row.original) as FlatRow;
        const senderKeys = Object.keys(original).filter((key) => key.startsWith("SENDER_"));
        if (senderKeys.some((key) => document[key] !== original[key])) {
          const now = new Date().toISOString();
          db.prepare("INSERT OR IGNORE INTO dae_revision_backups VALUES (?, 'dispatch-api-only-v1', ?, ?, ?)").run(row.id, row.payload, row.version, now);
          for (const key of senderKeys) document[key] = original[key];
          db.prepare("UPDATE dae_drafts SET payload = ?, version = version + 1, updated_at = ? WHERE id = ?").run(JSON.stringify(document), now, row.id);
        }
      }
      db.prepare("INSERT INTO app_migrations VALUES ('dispatch-api-only-v1')").run();
    }
  })();
  return db;
}

function profile(orderId = sampleOrderId) {
  const row = store().prepare("SELECT rules, version, updated_at FROM mapping_profiles WHERE id = ?").get(orderId) as { rules: string; version: number; updated_at: string };
  return { rules: JSON.parse(row.rules) as Rule[], version: row.version, updatedAt: row.updated_at };
}

export function getOrder(id: string) {
  const db = store();
  const row = db.prepare("SELECT payload FROM source_orders WHERE id = ?").get(id) as PayloadRow | undefined;
  if (!row) return null;
  const articles = db.prepare("SELECT payload FROM source_order_articles WHERE order_id = ? ORDER BY position").all(id) as PayloadRow[];
  return { id, source: { document: JSON.parse(row.payload) as FlatRow, articles: articles.map((item) => JSON.parse(item.payload) as FlatRow) } };
}
export function getOrders() {
  const rows = store().prepare("SELECT id FROM source_orders ORDER BY id").all() as { id: string }[];
  return rows.map((row) => getOrder(row.id)!);
}
export function getDemo() { return { ...getOrder(sampleOrderId)!, ...profile() }; }

export function getDae(id: string) {
  const db = store();
  if (!/^[1-9]\d*$/.test(id)) return null;
  const draft = db.prepare("SELECT * FROM dae_drafts WHERE id = ?").get(id) as DraftRow | undefined;
  if (!draft) return null;
  const articles = db.prepare("SELECT payload FROM dae_articles WHERE dae_id = ? ORDER BY position").all(id) as PayloadRow[];
  return { ...profile(draft.order_id), id: String(draft.id), orderId: draft.order_id, operationType: draft.operation_type, sourceVersion: draft.version, fieldVisibilityRules: getFieldVisibilityRules(), createdAt: draft.created_at, updatedAt: draft.updated_at, source: { document: { ...Object.fromEntries(optionalDocumentFields.map((field) => [field.key, null])), ...JSON.parse(draft.payload) } as FlatRow, articles: articles.map((row) => JSON.parse(row.payload) as FlatRow) } };
}
export function getDaes() {
  return store().prepare("SELECT d.id, d.order_id, d.operation_type, d.version, d.created_at, d.updated_at, d.payload, (SELECT COUNT(*) FROM dae_articles a WHERE a.dae_id = d.id) AS article_count FROM dae_drafts d ORDER BY d.id DESC").all() as { id: number; order_id: string; operation_type: OperationType; version: number; created_at: string; updated_at: string; payload: string; article_count: number }[];
}
export function createDae(orderId: string, operationType: OperationType = "VENTE") {
  if (!["ACHAT", "VENTE"].includes(operationType)) throw new Error("Choisissez ACHAT ou VENTE.");
  const order = getOrder(orderId);
  if (!order) throw new Error("Commande introuvable.");
  const db = store();
  const id = db.transaction(() => {
    const now = new Date().toISOString();
    const document = createPartyDocument(order.source.document, defaultDispatchDocument(), operationType);
    const result = db.prepare("INSERT INTO dae_drafts(order_id, payload, created_at, updated_at, operation_type) VALUES (?, ?, ?, ?, ?)").run(orderId, JSON.stringify(document), now, now, operationType);
    const insert = db.prepare("INSERT INTO dae_articles VALUES (?, ?, ?)");
    order.source.articles.forEach((row, index) => insert.run(result.lastInsertRowid, index, JSON.stringify(row)));
    return String(result.lastInsertRowid);
  })();
  return getDae(id)!;
}

function persistDae(id: string, source: Source, version: number) {
  const current = getDae(id);
  if (!current) throw new Error("DAE introuvable.");
  const original = getOrder(current.orderId)!;
  if (!source || !Array.isArray(source.articles) || source.articles.length !== original.source.articles.length) throw new Error("Liste des articles invalide.");
  const validateRow = (row: FlatRow, expected: FlatRow) => {
    if (!row || typeof row !== "object" || Array.isArray(row) || Object.keys(row).length !== Object.keys(expected).length) throw new Error("Champs du DAE invalides.");
    for (const [key, value] of Object.entries(expected)) {
      if (!Object.hasOwn(row, key)) throw new Error(`Champ manquant : ${key}`);
      if (key === "MOVEMENT_CHANGED_TRANSPORT_ARRANGEMENT" && row[key] === null) continue;
      if (value !== null && (typeof row[key] !== typeof value || (typeof row[key] === "number" && !Number.isFinite(row[key])))) throw new Error(`Type invalide : ${key}`);
    }
  };
  validateRow(source.document, current.source.document);
  source.articles.forEach((row, index) => validateRow(row, original.source.articles[index]));
  validateCodeChanges(source, current.source, current.rules);
  generateDae(current.orderId, source, current.rules);
  const db = store();
  db.transaction(() => {
    const result = db.prepare("UPDATE dae_drafts SET payload = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?").run(JSON.stringify(source.document), new Date().toISOString(), id, version);
    if (!result.changes) throw new Error("Ce DAE a été modifié ailleurs. Rechargez la page pour récupérer les modifications.");
    source.articles.forEach((row, index) => db.prepare("UPDATE dae_articles SET payload = ? WHERE dae_id = ? AND position = ?").run(JSON.stringify(row), id, index));
  })();
  return getDae(id)!;
}
export function saveDae(id: string, source: Source, version: number) {
  const current = getDae(id);
  if (!current) throw new Error("DAE introuvable.");
  const exportMode = Number(source?.document?.MOVEMENT_DESTINATION_TYPE_CODE) === 6;
  const protectedKeys = new Set(partyDefinitions.filter((party) => party.prefix !== "SENDER").flatMap((party) => [party.numberKey, ...addressFields.map((field) => field.key)].map((key) => `${party.prefix}_${key}`)));
  if (!exportMode) for (const key of Object.keys(current.source.document).filter((key) => protectedKeys.has(key))) {
    if (!source?.document || source.document[key] !== current.source.document[key]) throw new Error("Les coordonnées sont en lecture seule hors exportation. Utilisez la recherche par numéro d’accise.");
  }
  return persistDae(id, source, version);
}
export function selectDaeDispatch(id: string, lookupId: string, candidateId: string, version: number) {
  const current = getDae(id);
  if (!current) throw new Error("DAE introuvable.");
  const candidate = selectedSender(lookupId, candidateId);
  const source = structuredClone(current.source);
  const legacy: Record<string, string> = { DISPATCH_NAME: "SENDER_NAME", DISPATCH_STREET_NAME: "SENDER_STREET_NAME", DISPATCH_POSTCODE: "SENDER_POSTCODE", DISPATCH_CITY: "SENDER_CITY", DISPATCH_REFERENCE_OF_TAX_WAREHOUSE: "SENDER_EXCISE_NUMBER" };
  for (const { key } of senderFields) {
    if (key === "DISPATCH_COUNTRY" && !Object.hasOwn(source.document, key)) continue;
    const value = candidate.values[key] ?? candidate.values[legacy[key]];
    if (key.startsWith("DISPATCH_")) source.document[key] = value ?? "";
    else if (value) source.document[key] = value;
  }
  return persistDae(id, source, version);
}

export function selectDaeParty(id: string, target: Exclude<PartyTarget, "dispatch">, lookupId: string, candidateId: string, version: number) {
  const current = getDae(id);
  if (!current) throw new Error("DAE introuvable.");
  if (!["recipient", "delivery"].includes(target)) throw new Error("Type de coordonnées invalide.");
  if (current.operationType !== "VENTE" && Number(current.source.document.MOVEMENT_DESTINATION_TYPE_CODE) !== 6) throw new Error("La recherche du destinataire est disponible pour les ventes.");
  const candidate = selectedSender(lookupId, candidateId);
  const source = structuredClone(current.source);
  const prefix = target === "recipient" ? "RECIPIENT" : "DELIVERY";
  for (const field of addressFields) {
    const key = `${prefix}_${field.key}`;
    if (Object.hasOwn(source.document, key)) source.document[key] = candidate.values[`DISPATCH_${field.key}`] ?? "";
  }
  source.document[`${prefix}_TRADERID`] = candidate.values.DISPATCH_REFERENCE_OF_TAX_WAREHOUSE;
  return persistDae(id, source, version);
}

export function validateMapping(rules: Rule[], daeId?: string) {
  const data = daeId ? getDae(daeId) : getDemo();
  if (!data) throw new Error("DAE introuvable.");
  return daeId ? generateDae(getDae(daeId)!.orderId, data.source, rules) : generate(fixture.definition, data.source, rules);
}
export function saveMapping(rules: Rule[], version: number, daeId?: string) {
  validateMapping(rules, daeId);
  const orderId = daeId ? getDae(daeId)!.orderId : sampleOrderId;
  const result = store().prepare("UPDATE mapping_profiles SET rules = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?").run(JSON.stringify(rules), new Date().toISOString(), orderId, version);
  if (!result.changes) throw new Error("La configuration a changé. Rechargez la page avant de réessayer.");
  return daeId ? getDae(daeId)! : getDemo();
}
export function exportDae(daeId: string, sourceVersion?: number) {
  const dae = getDae(daeId);
  if (!dae) throw new Error("DAE introuvable.");
  if (sourceVersion !== undefined && sourceVersion !== dae.sourceVersion) throw new Error("Le DAE a changé. Rechargez la page avant de générer le JSON.");
  const payload = JSON.stringify(generateDae(dae.orderId, dae.source, dae.rules), null, 2);
  store().prepare("INSERT INTO json_exports(document_id, dae_id, mapping_version, payload, created_at) VALUES (?, ?, ?, ?, ?)").run(dae.orderId, dae.id, dae.version, payload, new Date().toISOString());
  return { filename: `DAE-${dae.orderId}.json`, payload };
}
export function getExports() { return store().prepare("SELECT id, document_id, dae_id, mapping_version, created_at FROM json_exports ORDER BY id DESC LIMIT 100").all(); }

export function deleteDae(id: string, sourceVersion: number) {
  if (!/^[1-9]\d*$/.test(id)) return false;
  const db = store();
  return db.transaction(() => {
    const row = db.prepare("SELECT version FROM dae_drafts WHERE id = ?").get(id) as { version: number } | undefined;
    if (!row) return false;
    if (row.version !== sourceVersion) throw new Error("Ce DAE a été modifié. Rechargez la liste avant de le supprimer.");
    db.prepare("DELETE FROM dae_articles WHERE dae_id = ?").run(id);
    db.prepare("DELETE FROM dae_revision_backups WHERE dae_id = ?").run(id);
    db.prepare("UPDATE json_exports SET dae_id = NULL WHERE dae_id = ?").run(id);
    db.prepare("DELETE FROM dae_drafts WHERE id = ?").run(id);
    return true;
  })();
}

function generateDae(orderId: string, source: Source, rules: Rule[]): Value {
  const definition = fixtureFor(orderId).definition;
  const canonical = new Map(definition.rules.map((rule) => [rule.target, rule]));
  const managed = (target: string) => /\/(ConsignorTrader|PlaceOfDispatchTrader|ConsigneeTrader|DeliveryPlaceTrader)\//.test(target);
  // These parties are DAE snapshots, independent of order-mapping customizations.
  const fixed = rules.map((rule) => managed(rule.target) ? { ...rule, source: canonical.get(rule.target)?.source ?? rule.source } : rule);
  const output = generate(definition, source, fixed) as Record<string, Value>;
  const body = output.SubmittedDraftOfEADESAD as Record<string, Value>;
  for (const party of partyDefinitions) {
    const previous = body[party.target];
    const fields = [{ key: party.numberKey, target: party.numberTarget }, ...addressFields.filter((field) => field.key !== "COUNTRY" || !["DISPATCH", "DELIVERY"].includes(party.prefix))];
    const snapshot = Object.fromEntries(fields.filter((field) => Object.hasOwn(source.document, `${party.prefix}_${field.key}`) && (field.key !== "COUNTRY" || source.document[`${party.prefix}_${field.key}`])).map((field) => [field.target, source.document[`${party.prefix}_${field.key}`]]));
    body[party.target] = { ...(previous && typeof previous === "object" && !Array.isArray(previous) ? previous : {}), ...snapshot };
  }
  for (const field of optionalDocumentFields) {
    if (Object.hasOwn(source.document, field.key)) body[field.target.split("/").at(-1)!] = source.document[field.key];
  }
  const header = body.HeaderEadEsad as Record<string, Value>;
  if (header.ChangedTransportArrangement === null) delete header.ChangedTransportArrangement;
  return applyFieldVisibility(output, source.document, getFieldVisibilityRules());
}

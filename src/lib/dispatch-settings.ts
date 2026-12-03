import "server-only";
import seed from "../../fixtures/expediteurs-response.json";
import { getDatabase } from "./db";
import { selectedSender } from "./sender-results";
import type { FlatRow } from "./mapping-engine";

export type Address = { exciseNumber: string; name: string; street: string; postcode: string; city: string; country: string; customsOffice: string };
export type DispatchSettings = { sender: Address; locations: Address[]; defaultLocation: string; version: number };
const columns = ["exciseNumber", "name", "street", "postcode", "city", "country", "customsOffice"] as const;

function store() {
  const db = getDatabase();
  db.exec(`CREATE TABLE IF NOT EXISTS dispatch_directory (
    kind TEXT NOT NULL CHECK(kind IN ('sender','location')), excise_number TEXT NOT NULL,
    payload TEXT NOT NULL, PRIMARY KEY(kind, excise_number));
    CREATE TABLE IF NOT EXISTS dispatch_preferences (
    id INTEGER PRIMARY KEY CHECK(id = 1), sender_number TEXT NOT NULL, default_location TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1);`);
  db.transaction(() => {
    if (db.prepare("SELECT id FROM dispatch_preferences WHERE id = 1").get()) return;
    const addresses: Address[] = seed.entreposage.map((item) => ({
      exciseNumber: item.numero, name: item.lieuSeed.raisonSociale,
      street: [("numeroVoie" in item.lieuSeed ? item.lieuSeed.numeroVoie : ""), item.lieuSeed.nomVoie].filter(Boolean).join(" "),
      postcode: item.lieuSeed.codePostal, city: item.lieuSeed.commune, country: item.lieuSeed.codePays,
      customsOffice: item.bureauRattachement.codeUE,
    }));
    const insert = db.prepare("INSERT OR IGNORE INTO dispatch_directory VALUES (?, ?, ?)");
    for (const address of addresses) insert.run("location", address.exciseNumber, JSON.stringify(address));
    insert.run("sender", addresses[0].exciseNumber, JSON.stringify(addresses[0]));
    db.prepare("INSERT INTO dispatch_preferences VALUES (1, ?, ?, 1)").run(addresses[0].exciseNumber, addresses[0].exciseNumber);
  })();
  return db;
}

export function getDispatchSettings(): DispatchSettings {
  const db = store();
  const preference = db.prepare("SELECT * FROM dispatch_preferences WHERE id = 1").get() as { sender_number: string; default_location: string; version: number };
  const sender = db.prepare("SELECT payload FROM dispatch_directory WHERE kind = 'sender' AND excise_number = ?").get(preference.sender_number) as { payload: string };
  const locations = db.prepare("SELECT payload FROM dispatch_directory WHERE kind = 'location' ORDER BY excise_number").all() as { payload: string }[];
  return { sender: JSON.parse(sender.payload), locations: locations.map((row) => JSON.parse(row.payload)), defaultLocation: preference.default_location, version: preference.version };
}

export function saveDispatchSettings(sender: unknown, defaultLocation: unknown, version: unknown) {
  if (!sender || typeof sender !== "object" || !Number.isInteger(version) || typeof defaultLocation !== "string") throw new Error("Paramètres d’expédition invalides.");
  const address = sender as Address;
  for (const key of columns) if (typeof address[key] !== "string" || !address[key].trim() || address[key].length > 300) throw new Error("Complétez toutes les coordonnées de l’expéditeur.");
  if (!/^[A-Z]{2}[A-Z0-9]{11}$/.test(address.exciseNumber) || !/^[A-Z]{2}$/.test(address.country) || !/^[A-Z]{2}[A-Z0-9]{6}$/.test(address.customsOffice)) throw new Error("Numéro d’accise, pays ou bureau de douane invalide.");
  const db = store();
  db.transaction(() => {
    if (!db.prepare("SELECT 1 FROM dispatch_directory WHERE kind = 'location' AND excise_number = ?").get(defaultLocation)) throw new Error("Lieu d’expédition inconnu.");
    const result = db.prepare("UPDATE dispatch_preferences SET sender_number = ?, default_location = ?, version = version + 1 WHERE id = 1 AND version = ?").run(address.exciseNumber, defaultLocation, version);
    if (!result.changes) throw new Error("Les paramètres ont changé. Rechargez la page.");
    const clean = Object.fromEntries(columns.map((key) => [key, address[key].trim()]));
    db.prepare("INSERT INTO dispatch_directory VALUES ('sender', ?, ?) ON CONFLICT(kind, excise_number) DO UPDATE SET payload = excluded.payload").run(address.exciseNumber, JSON.stringify(clean));
  })();
  return getDispatchSettings();
}

export function addDispatchLocation(lookupId: string, candidateId: string) {
  const { values } = selectedSender(lookupId, candidateId);
  const address: Address = { exciseNumber: values.DISPATCH_REFERENCE_OF_TAX_WAREHOUSE, name: values.DISPATCH_NAME, street: values.DISPATCH_STREET_NAME ?? "", postcode: values.DISPATCH_POSTCODE ?? "", city: values.DISPATCH_CITY ?? "", country: values.DISPATCH_COUNTRY ?? "", customsOffice: values.CUSTOMS_REFERENCE_NUMBER ?? "" };
  const db = store();
  db.transaction(() => {
    db.prepare("INSERT INTO dispatch_directory VALUES ('location', ?, ?) ON CONFLICT(kind, excise_number) DO UPDATE SET payload = excluded.payload").run(address.exciseNumber, JSON.stringify(address));
    db.prepare("UPDATE dispatch_preferences SET version = version + 1 WHERE id = 1").run();
  })();
  return getDispatchSettings();
}

export function defaultDispatchDocument(): FlatRow {
  const settings = getDispatchSettings();
  const location = settings.locations.find((item) => item.exciseNumber === settings.defaultLocation);
  if (!location) throw new Error("Configurez un lieu d’expédition par défaut.");
  return {
    SENDER_EXCISE_NUMBER: settings.sender.exciseNumber, SENDER_NAME: settings.sender.name,
    SENDER_STREET_NAME: settings.sender.street, SENDER_POSTCODE: settings.sender.postcode,
    SENDER_CITY: settings.sender.city, SENDER_COUNTRY: settings.sender.country,
    DISPATCH_REFERENCE_OF_TAX_WAREHOUSE: location.exciseNumber, DISPATCH_NAME: location.name,
    DISPATCH_STREET_NAME: location.street, DISPATCH_POSTCODE: location.postcode, DISPATCH_CITY: location.city, DISPATCH_COUNTRY: location.country,
    CUSTOMS_REFERENCE_NUMBER: location.customsOffice,
  };
}

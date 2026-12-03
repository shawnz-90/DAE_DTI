import "server-only";
import { getDatabase } from "./db";
import type { FieldVisibilityRule } from "./field-visibility";

const defaults: FieldVisibilityRule[] = [
  { target: "/SubmittedDraftOfEADESAD/ExportCountryDestination", label: "Pays de destination à l’exportation", destinations: [6], origins: null, explanation: "Uniquement pour une exportation (destination 6)." },
  { target: "/SubmittedDraftOfEADESAD/Dispatchimportoffice", label: "Bureau de douane d’importation", destinations: null, origins: [2], explanation: "Uniquement en suite d’importation (origine 2), quel que soit le type de destination." },
  { target: "/SubmittedDraftOfEADESAD/ComplementConsigneeTrader", label: "Informations du destinataire exonéré", destinations: [5], origins: null, explanation: "Uniquement pour un destinataire exonéré (destination 5)." },
  { target: "/SubmittedDraftOfEADESAD/DeliveryPlaceCustomsOffice", label: "Bureau de douane d’exportation", destinations: [6], origins: null, explanation: "Uniquement pour une exportation (destination 6). Ce n’est pas l’adresse de livraison." },
  { target: "/SubmittedDraftOfEADESAD/DeliveryPlaceTrader", label: "Lieu de livraison", destinations: [1, 2, 3, 4, 5, 8, 9, 10], origins: null, explanation: "Masqué à l’exportation : remplacé par le bureau de douane d’exportation." },
  { target: "/SubmittedDraftOfEADESAD/DeliveryPlaceTrader/Traderid", label: "Numéro d’accise du lieu de livraison", destinations: [1, 5, 8, 9, 10], origins: null, explanation: "Pour un DE (2), un DETO (3) ou une livraison directe (4), aucun numéro d’entrepôt n’est demandé ici." },
];
export function getFieldVisibilityRules(): FieldVisibilityRule[] {
  const db = getDatabase();
  db.exec(`CREATE TABLE IF NOT EXISTS dae_field_visibility_rules (
    target TEXT PRIMARY KEY, label TEXT NOT NULL, destinations TEXT, origins TEXT, explanation TEXT NOT NULL)`);
  db.transaction(() => {
    const insert = db.prepare("INSERT OR IGNORE INTO dae_field_visibility_rules VALUES (?, ?, ?, ?, ?)");
    for (const rule of defaults) insert.run(rule.target, rule.label, rule.destinations ? JSON.stringify(rule.destinations) : null, rule.origins ? JSON.stringify(rule.origins) : null, rule.explanation);
  })();
  const rows = db.prepare("SELECT * FROM dae_field_visibility_rules ORDER BY rowid").all() as { target: string; label: string; destinations: string | null; origins: string | null; explanation: string }[];
  return rows.map((row) => ({ ...row, destinations: row.destinations ? JSON.parse(row.destinations) : null, origins: row.origins ? JSON.parse(row.origins) : null }));
}

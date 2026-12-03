import "server-only";
import { randomUUID } from "node:crypto";
import { getDatabase } from "./db";
import type { SenderCandidate } from "./expediteur-api-core";
function store() {
  const db = getDatabase();
  db.exec("CREATE TABLE IF NOT EXISTS sender_lookup_results (id TEXT PRIMARY KEY, reference_number TEXT NOT NULL, candidates TEXT NOT NULL, expires_at INTEGER NOT NULL)");
  return db;
}
export function rememberSenders(referenceNumber: string, candidates: SenderCandidate[]) {
  const db = store();
  const id = randomUUID();
  db.prepare("DELETE FROM sender_lookup_results WHERE expires_at < ?").run(Date.now());
  db.prepare("INSERT INTO sender_lookup_results VALUES (?, ?, ?, ?)").run(id, referenceNumber, JSON.stringify(candidates), Date.now() + 15 * 60 * 1000);
  return id;
}
export function selectedSender(lookupId: string, candidateId: string): SenderCandidate {
  const row = store().prepare("SELECT candidates, expires_at FROM sender_lookup_results WHERE id = ?").get(lookupId) as { candidates: string; expires_at: number } | undefined;
  if (!row || row.expires_at < Date.now()) throw new Error("La recherche a expiré. Relancez la recherche de l’expéditeur.");
  const candidate = (JSON.parse(row.candidates) as SenderCandidate[]).find((item) => item.id === candidateId);
  if (!candidate) throw new Error("Expéditeur absent des résultats de l’API.");
  return candidate;
}

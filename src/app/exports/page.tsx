import { getExports } from "@/lib/demo-store";
import Link from "next/link";
export const dynamic = "force-dynamic";
export default function ExportsPage() {
  const rows = getExports() as { id: number; document_id: string; dae_id: number | null; mapping_version: number; created_at: string }[];
  return <><h2>Historique des générations</h2><p>Chaque export conserve un instantané JSON et la version des correspondances.</p><div className="table-scroll"><table className="data-table"><thead><tr><th>N°</th><th>Commande d’origine</th><th>DAE</th><th>Version du profil</th><th>Date (Europe/Paris)</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td>{row.id}</td><td>{row.document_id}</td><td>{row.dae_id ? <Link className="text-link" href={`/daes/${row.dae_id}`}>DAE-{String(row.dae_id).padStart(6, "0")}</Link> : "—"}</td><td>{row.mapping_version}</td><td>{new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "medium", timeZone: "Europe/Paris" }).format(new Date(row.created_at))}</td></tr>)}{!rows.length && <tr><td colSpan={5}>Aucun export pour le moment.</td></tr>}</tbody></table></div></>;
}

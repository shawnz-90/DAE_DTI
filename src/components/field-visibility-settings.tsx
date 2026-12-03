"use client";
import { useState } from "react";
import { Select, Tag } from "antd";
import { isFieldVisible, type FieldVisibilityRule } from "@/lib/field-visibility";
export function FieldVisibilitySettings({ rules }: { rules: FieldVisibilityRule[] }) {
  const [destination, setDestination] = useState(1);
  const [origin, setOrigin] = useState(1);
  const document = { MOVEMENT_DESTINATION_TYPE_CODE: destination, ORIGIN_TYPE_CODE: origin };
  return <div className="workbench"><div><span className="page-eyebrow">RÈGLES D’AFFICHAGE</span><h2>Champs selon le type de mouvement</h2><p>Les champs masqués ne sont pas inclus dans l’aperçu ni dans le JSON exporté. Leurs valeurs enregistrées sont conservées si vous changez de type. Ces règles sont stockées dans la base de l’application.</p></div>
    <div className="settings-grid"><label>Type de destination<Select style={{ width: "100%" }} value={destination} onChange={setDestination} options={[{ value: 1, label: "1 — Entrepôt fiscal (EA)" }, { value: 2, label: "2 — Destinataire enregistré (DE)" }, { value: 6, label: "6 — Exportation" }]} /></label><label>Type d’origine<Select style={{ width: "100%" }} value={origin} onChange={setOrigin} options={[{ value: 1, label: "1 — Entrepôt fiscal" }, { value: 2, label: "2 — Importation" }]} /></label></div>
    <div className="table-scroll"><table className="data-table"><thead><tr><th scope="col">Champ</th><th scope="col">État pour ce mouvement</th><th scope="col">Règle</th></tr></thead><tbody>{rules.map((rule) => <tr key={rule.target}><th scope="row">{rule.label}<details className="technical-details"><summary>Chemin JSON</summary><code>{rule.target}</code></details></th><td>{isFieldVisible(rule.target, document, rules) ? <Tag color="blue">Affiché</Tag> : <Tag>Masqué et exclu du JSON</Tag>}</td><td>{rule.explanation}</td></tr>)}</tbody></table></div>
    <p>Seuls les champs soumis à une règle sont listés. Les autres champs restent affichés. Cette liste décrit l’affichage et ne remplace pas les contrôles de validité de GAMMA2.</p>
    <a className="text-link" href="https://www.douane.gouv.fr/sites/default/files/uploads/files/2025/Guide%20explicatif%20des%20principales%20erreurs%20en%20DTI%2B.pdf" target="_blank" rel="noreferrer">Consulter le guide officiel DTI+ →</a>
  </div>;
}

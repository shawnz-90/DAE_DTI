"use client";

import { useEffect, useState } from "react";
import { Alert, Button, Input, Modal, Select, Space, Spin, Tag } from "antd";
import { describeTarget, type Rule, type Source, type Value } from "@/lib/mapping-engine";

type Demo = { id: string; source: Source; rules: Rule[]; version: number; updatedAt: string };
const display = (value: Value | undefined) => value === undefined ? "—" : typeof value === "string" ? value : JSON.stringify(value);

export function MappingWorkbench({ daeId }: { daeId?: string }) {
  const [demo, setDemo] = useState<Demo>();
  const [rules, setRules] = useState<Rule[]>([]);
  const [dirty, setDirty] = useState(false);
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState("all");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string>();

  useEffect(() => {
    fetch(daeId ? `/api/daes/${daeId}` : "/api/demo").then(async (response) => {
      if (!response.ok) throw new Error("Chargement impossible.");
      const data: Demo = await response.json();
      setDemo(data); setRules(data.rules);
    }).catch((err: Error) => setError(err.message));
  }, [daeId]);

  async function action(kind: "save" | "preview" | "export") {
    if (!demo) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(kind === "save" ? "/api/mappings" : kind === "preview" ? "/api/preview" : "/api/exports", {
        method: kind === "save" ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: kind === "export" ? JSON.stringify({ daeId }) : JSON.stringify({ rules, version: demo.version, daeId }),
      });
      if (!response.ok) throw new Error((await response.json()).error ?? "Opération impossible.");
      if (kind === "save") {
        const data: Demo = await response.json(); setDemo({ ...demo, rules: data.rules, version: data.version }); setRules(data.rules); setDirty(false); setNotice("Correspondances enregistrées.");
      } else if (kind === "preview") {
        setPreview(JSON.stringify(await response.json(), null, 2));
      } else {
        const url = URL.createObjectURL(await response.blob());
        const link = document.createElement("a"); link.href = url; link.download = `DAE-${String(demo.source.document.ORDER_NUMBER)}.json`; link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000); setNotice("Fichier JSON généré et téléchargement lancé.");
      }
    } catch (err) { setError(err instanceof Error ? err.message : "Opération impossible."); }
    finally { setBusy(false); }
  }

  if (!demo) return error ? <Alert type="error" title={error} /> : <Spin description="Chargement des données…"><div style={{ minHeight: 140 }} /></Spin>;
  const managed = (target: string) => /\/(ConsignorTrader|PlaceOfDispatchTrader|ConsigneeTrader|DeliveryPlaceTrader)\//.test(target);
  const filtered = rules.filter((rule) => !managed(rule.target)).filter((rule) => (scope === "all" || rule.source.startsWith(`${scope}.`)) && `${describeTarget(rule.target).group} ${describeTarget(rule.target).label} ${rule.target} ${rule.source}`.toLowerCase().includes(query.toLowerCase()));

  return <div className="workbench">
    <div className="workbench-toolbar"><div><Tag color="blue">{daeId ? "APERÇU DU DAE" : "PROFIL DE CORRESPONDANCE"}</Tag><h2>{daeId ? `DAE-${daeId.padStart(6, "0")}` : "Correspondances DAE"}</h2><p>{demo.source.articles.length} articles · {rules.length} correspondances · Version {demo.version}</p></div><Space wrap><Button onClick={() => action("preview")} disabled={busy}>Aperçu JSON</Button><Button onClick={() => action("save")} disabled={!dirty || busy} loading={busy}>Enregistrer</Button>{daeId ? <Button type="primary" onClick={() => action("export")} disabled={dirty || busy}>Générer le JSON</Button> : <Button type="primary" href="/daes">Voir les DAE</Button>}</Space></div>
    <Alert type="info" showIcon title="Coordonnées des parties" description="Les coordonnées sont copiées depuis les paramètres ou la commande selon le choix ACHAT / VENTE. Elles sont exclues des correspondances de commande. L’aperçu et l’export utilisent les coordonnées enregistrées dans le DAE." />
    {error && <Alert type="error" showIcon title={error} />}
    {notice && <Alert type="success" showIcon title={notice} />}
    {dirty && <Tag color="orange">Modifications non enregistrées</Tag>}
    <div className="mapping-filters"><Input aria-label="Rechercher une correspondance" placeholder="Rechercher un champ cible ou source…" value={query} onChange={(event) => setQuery(event.target.value)} allowClear /><Select aria-label="Filtrer par table" value={scope} onChange={setScope} options={[{ value: "all", label: "Toutes les tables" }, { value: "document", label: "En-tête du document" }, { value: "articles", label: "Articles" }]} /></div>
    <div className="mapping-groups">{Array.from(new Set(filtered.map((rule) => describeTarget(rule.target).group))).map((group) => <section className="mapping-section" key={group}><div className="section-heading"><h3>{group}</h3><span>{filtered.filter((rule) => describeTarget(rule.target).group === group).length} champs</span></div><div className="mapping-card-grid">{filtered.filter((rule) => describeTarget(rule.target).group === group).map((rule) => {
      const isArticle = rule.source.startsWith("articles.");
      const row = isArticle ? demo.source.articles[0] : demo.source.document;
      const prefix = isArticle ? "articles." : "document.";
      const options = Object.entries(row ?? {}).filter(([, value]) => rule.type === "null" || (value === null ? "null" : typeof value) === rule.type).map(([key]) => ({ value: prefix + key, label: key }));
      const label = describeTarget(rule.target).label;
      return <div className="mapping-card" key={rule.target}><div className="mapping-card-title"><h4>{label}</h4><span>{isArticle ? "Article" : "Commande"}</span></div><label className="field-label" htmlFor={`source-${rule.target}`}>Champ source</label><Select id={`source-${rule.target}`} aria-label={`Source · ${group} · ${label}`} showSearch optionFilterProp="label" value={rule.source} options={options} style={{ width: "100%" }} disabled={busy} onChange={(source) => { setRules((current) => current.map((item) => item.target === rule.target ? { ...item, source } : item)); setDirty(true); setNotice(""); }} /><span className="field-label mapping-value-label">{isArticle ? "Valeur du premier article" : "Valeur"}</span><div className={`mapping-value${row?.[rule.source.slice(9)] === null ? " is-empty" : ""}`}>{row?.[rule.source.slice(9)] === null ? "Non renseigné" : display(row?.[rule.source.slice(9)])}</div><details className="technical-details"><summary>Chemin JSON</summary><code>{rule.target}</code></details></div>;
    })}</div></section>)}</div>
    {!filtered.length && <p>Aucune correspondance trouvée.</p>}
    <Modal title="Aperçu du JSON généré" open={preview !== undefined} onCancel={() => setPreview(undefined)} footer={<Button onClick={() => setPreview(undefined)}>Fermer</Button>} width={1000}><pre className="json-preview">{preview}</pre></Modal>
  </div>;
}


"use client";
import { useEffect, useState } from "react";
import { Alert, Button, Input, Radio, Spin } from "antd";
import type { Address, DispatchSettings } from "@/lib/dispatch-settings";
import { SenderLookup, type SenderSelection } from "./sender-lookup";
import { readApiResponse } from "@/lib/api-response";
const labels: { key: keyof Address; label: string }[] = [
  { key: "exciseNumber", label: "N° d’accise de l’expéditeur" }, { key: "name", label: "Raison sociale" },
  { key: "street", label: "Adresse" }, { key: "postcode", label: "Code postal" },
  { key: "city", label: "Ville" }, { key: "country", label: "Code pays" }, { key: "customsOffice", label: "Bureau de rattachement" },
];
export function DispatchSettingsForm() {
  const [settings, setSettings] = useState<DispatchSettings>();
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => { fetch("/api/settings/dispatch", { cache: "no-store" }).then(readApiResponse<DispatchSettings>).then(setSettings).catch((err: Error) => setError(err.message)); }, []);
  async function save() {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/settings/dispatch", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(settings) });
      setSettings(await readApiResponse<DispatchSettings>(response)); setDirty(false); setNotice("Paramètres enregistrés. Ils seront appliqués aux nouveaux DAE.");
    } catch (err) { setError(err instanceof Error ? err.message : "Enregistrement impossible."); } finally { setBusy(false); }
  }
  async function add(selection: SenderSelection) {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/settings/dispatch", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(selection) });
      setSettings(await readApiResponse<DispatchSettings>(response)); setNotice("Lieu ajouté au répertoire. Sélectionnez-le puis enregistrez pour le définir par défaut.");
    } finally { setBusy(false); }
  }
  if (!settings) return error ? <Alert type="error" title={error} /> : <Spin />;
  return <div className="workbench">
    <div className="workbench-toolbar"><div><span className="page-eyebrow">PARAMÈTRES D’EXPÉDITION</span><h2>Expéditeur et lieux d’expédition</h2><p>Cette entreprise est l’expéditeur des DAE et aussi le destinataire des ACHATS. Les DAE existants restent inchangés.</p></div><Button type="primary" onClick={save} loading={busy} disabled={!dirty || pending}>Enregistrer</Button></div>
    {error && <Alert type="error" showIcon title={error} />}{notice && <Alert type="success" showIcon title={notice} />}
    <section className="detail-card"><h3>Expéditeur</h3><div className="settings-fields"><div className="settings-grid">{labels.map(({ key, label }) => <label key={key}>{label}<Input value={settings.sender[key]} disabled={busy || pending} maxLength={300} onChange={(e) => { setSettings({ ...settings, sender: { ...settings.sender, [key]: ["exciseNumber", "country", "customsOffice"].includes(key) ? e.target.value.toUpperCase() : e.target.value } }); setDirty(true); setNotice(""); }} /></label>)}</div></div></section>
    <section className="detail-card"><h3>Lieu par défaut : expédition / livraison</h3><div className="settings-fields"><p>Ce lieu est utilisé pour l’expédition des VENTES et la livraison des ACHATS. Les adresses proviennent du référentiel douanier.</p><Radio.Group className="sender-options" value={settings.defaultLocation} disabled={busy || pending} onChange={(e) => { setSettings({ ...settings, defaultLocation: e.target.value }); setDirty(true); setNotice(""); }}>{settings.locations.map((item) => <Radio value={item.exciseNumber} key={item.exciseNumber}><strong>{item.name}</strong><span>{item.exciseNumber}</span><span>{[item.street, item.postcode, item.city, item.country].filter(Boolean).join(" · ")}</span><span>Bureau : {item.customsOffice || "Non renseigné"}</span></Radio>)}</Radio.Group></div></section>
    <section className="detail-card"><h3>Ajouter ou actualiser un lieu par l’API</h3><p className="group-hint">Enregistrez les modifications avant de lancer une recherche. Le choix d’un résultat l’ajoute au répertoire sans changer le lieu par défaut.</p><SenderLookup initialNumber={settings.sender.exciseNumber} disabled={busy || dirty} onSelect={add} onPending={setPending} /></section>
  </div>;
}

"use client";
import { useEffect, useState } from "react";
import { Alert, Button, Input, InputNumber, Select, Space, Spin, Switch } from "antd";
import { senderFields, type ApiConfig } from "@/lib/expediteur-api-core";
import { readApiResponse } from "@/lib/api-response";
import { ApiErrorAlert } from "@/components/api-error-alert";
type Settings = { config: ApiConfig; version: number; updatedAt: string; credentialConfigured: boolean; cookieConfigured: boolean };
export function ApiSettings() {
  const [settings, setSettings] = useState<Settings>();
  const [config, setConfig] = useState<ApiConfig>();
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [apiError, setApiError] = useState<Error | null>(null);
  const [number, setNumber] = useState("FR001117E0337");
  const [cookie, setCookie] = useState("");
  const [clearCookie, setClearCookie] = useState(false);
  useEffect(() => { fetch("/api/settings/expediteur").then(async (r) => { if (!r.ok) throw new Error("Chargement impossible."); const data: Settings = await r.json(); setSettings(data); setConfig(data.config); }).catch((err: Error) => setError(err.message)); }, []);
  const change = (patch: Partial<ApiConfig>) => { setConfig((value) => value ? { ...value, ...patch } : value); setDirty(true); setNotice(""); };
  async function save() {
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/settings/expediteur", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ config, version: settings?.version, cookie: cookie || undefined, clearCookie }) });
      const data = await r.json(); if (!r.ok) throw new Error(data.error);
      setSettings(data); setConfig(data.config); setCookie(""); setClearCookie(false); setDirty(false); setNotice("Paramètres API enregistrés.");
    } catch (err) { setError(err instanceof Error ? err.message : "Enregistrement impossible."); } finally { setBusy(false); }
  }
  async function test() {
    setBusy(true); setError(""); setNotice(""); setApiError(null);
    try {
      const r = await fetch(`/api/referentiels/expediteurs?exciseNumber=${encodeURIComponent(number)}`);
      const data = await readApiResponse<{ disabled: boolean; candidates: unknown[] }>(r);
      setNotice(data.disabled ? "La connexion est désactivée." : `${data.candidates.length} résultat(s) reçu(s). La connexion et les correspondances fonctionnent.`);
    } catch (err) { setApiError(err instanceof Error ? err : new Error("Test impossible.")); } finally { setBusy(false); }
  }
  if (!config || !settings) return error ? <Alert type="error" title={error} /> : <Spin />;
  return <div className="workbench"><div className="workbench-toolbar"><div><span className="page-eyebrow">CONNEXIONS</span><h2>API des lieux d’expédition</h2><p>Recherche en temps réel du lieu de départ des marchandises.</p></div><Button type="primary" onClick={save} loading={busy} disabled={!dirty}>Enregistrer les paramètres</Button></div>
    {error && <Alert type="error" showIcon title={error} />}{apiError && <ApiErrorAlert error={apiError} />}{notice && <Alert type="success" showIcon title={notice} />}
    <Alert type="info" showIcon title="Connexion par cookie de session" description="Le format entreposage / lieuSeed est préconfiguré. Enregistrez un cookie valide pour interroger le référentiel douanier. Un cookie expiré doit être remplacé." />
    <section className="detail-card"><h3>Connexion</h3><div className="settings-fields"><div className="settings-toggle"><span>Activer la connexion API</span><Switch checked={config.enabled} onChange={(enabled) => change({ enabled })} /></div><label>URL de l’API<Input value={config.urlTemplate} onChange={(e) => change({ urlTemplate: e.target.value })} /></label><span className="field-hint">La variable {"{exciseNumber}"} est remplacée par le numéro saisi lors de la recherche. Aucun appel n’est effectué à l’ouverture du DAE.</span><label>N° d’accise proposé pour la recherche<Input value={config.referenceNumber} onChange={(e) => change({ referenceNumber: e.target.value.toUpperCase() })} /></label><div className="settings-grid"><label>Délai maximal (ms)<InputNumber min={1000} max={30000} value={config.timeoutMs} onChange={(value) => value !== null && change({ timeoutMs: value })} /></label><label>Chemin de la liste des résultats<Input placeholder="Vide si la réponse est directement une liste" value={config.resultsPath} onChange={(e) => change({ resultsPath: e.target.value })} /></label></div></div></section>
    <section className="detail-card"><h3>Authentification</h3><div className="settings-fields"><label>Mode<Select value={config.authMode} onChange={(authMode) => change({ authMode })} options={[{ value: "none", label: "Sans authentification" }, { value: "bearer", label: "Jeton Bearer" }, { value: "cookie", label: "Cookie de session" }]} /></label>{config.authMode === "cookie" && <><label>Cookie<Input.Password aria-label="Cookie" autoComplete="new-password" placeholder={settings.cookieConfigured && !clearCookie ? "Cookie enregistré — laissez vide pour le conserver" : "nom=valeur; autre_nom=autre_valeur"} value={cookie} onChange={(e) => { setCookie(e.target.value); setClearCookie(false); setDirty(true); setNotice(""); }} /></label><span className="field-hint">Collez uniquement la valeur de l’en-tête Cookie, sans le préfixe « Cookie: ». La valeur enregistrée n’est jamais renvoyée au navigateur.</span><div className="settings-toggle"><span>{clearCookie ? "Suppression du cookie en attente d’enregistrement" : settings.cookieConfigured ? "Cookie enregistré" : "Aucun cookie enregistré"}</span>{settings.cookieConfigured && <Button size="small" onClick={() => { setCookie(""); setClearCookie(true); setDirty(true); }}>Retirer le cookie</Button>}</div></>}<details className="secondary-details"><summary>Authentification par variable d’environnement (facultatif)</summary><label>Nom de la variable du serveur<Input value={config.credentialEnv} onChange={(e) => change({ credentialEnv: e.target.value })} /></label><span className="field-hint">Le cookie enregistré est prioritaire. Cette variable peut servir d’alternative ; ne saisissez pas sa valeur ici.</span></details>{config.authMode !== "none" && !settings.credentialConfigured && !dirty && <Alert type="warning" title="Aucun identifiant utilisable. Enregistrez un cookie valide." />}</div></section>
    <section className="detail-card"><h3>Correspondances de la réponse API</h3><div className="settings-fields"><p>Indiquez le chemin de chaque champ dans un résultat. Utilisez « + » pour assembler une adresse et « | » pour proposer des alternatives.</p><div className="settings-grid">{senderFields.map((field) => <label key={field.key}>{field.label}<Input value={config.fields[field.key]} onChange={(e) => change({ fields: { ...config.fields, [field.key]: e.target.value } })} /></label>)}</div></div></section>
    <section className="detail-card"><h3>Tester la connexion enregistrée</h3><div className="settings-fields"><Space.Compact><Input aria-label="Numéro d’accise de test" value={number} onChange={(e) => setNumber(e.target.value.toUpperCase())} /><Button onClick={test} disabled={dirty || busy} loading={busy}>Tester la connexion</Button></Space.Compact>{dirty && <span className="field-hint">Enregistrez les paramètres avant de tester la connexion.</span>}</div></section>
  </div>;
}

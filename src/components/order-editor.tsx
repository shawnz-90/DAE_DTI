"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Input, Select, Space } from "antd";
import { describeTarget, type FlatRow, type Rule, type Source, type Value } from "@/lib/mapping-engine";
import { SenderLookup, type SenderSelection } from "@/components/sender-lookup";
import { codeFieldFor, selectedCodeValue } from "@/lib/customs-code-options";

import { isFieldVisible, optionalDocumentFields, type FieldVisibilityRule } from "@/lib/field-visibility";

import { partyDefinitions, addressFields, type OperationType, type PartyTarget } from "@/lib/dae-parties";

type Demo = { id: string; orderId: string; operationType: OperationType; source: Source; rules: Rule[]; sourceVersion: number; fieldVisibilityRules: FieldVisibilityRule[] };
type Field = { key: string; label: string; type: string; value: Value; target?: string; submissionType?: number };

const mainArticleFields = ["BODY_RECORD_UNIQUE_REFERENCE", "DESIGNATION_OF_ORIGIN", "COMMERCIAL_DESCRIPTION", "QUANTITY", "ALCOHOLIC_STRENGTH_BY_VOLUME_IN_PERCENTAGE", "CN_CODE", "NUMBER_OF_PACKAGES", "GROSS_MASS", "NET_MASS"];

function EditorField({ field, disabled, onChange, onInvalid, compact = false }: { compact?: boolean; field: Field; disabled: boolean; onChange: (value: Value) => void; onInvalid: (invalid: boolean) => void }) {
  const [raw, setRaw] = useState(() => field.type === "null" ? JSON.stringify(field.value, null, 2) : String(field.value ?? ""));
  const [invalid, setInvalid] = useState(false);
  const id = `field-${field.key}`;
  const codeField = codeFieldFor(field.target);
  if (codeField) {
    const selected = field.value === null || field.value === undefined ? undefined : Number(field.value);
    const options = codeField.options.map((option) => ({ ...option, disabled: option.disabled || (field.target?.endsWith("/OriginTypeCode") && ((field.submissionType === 1 && option.value === 3) || (field.submissionType === 3 && option.value !== 3))) }));
    if (selected !== undefined && !options.some((option) => option.value === selected)) options.unshift({ value: selected, label: "Valeur enregistrée à remplacer", disabled: true });
    return <div className="detail-field"><label htmlFor={id}>{codeField.label}</label><Select id={id} style={{ width: "100%" }} value={selected} options={options} disabled={disabled || codeField.readOnly} allowClear={codeField.nullable} placeholder="Non renseigné" onChange={(value: number | undefined) => { onInvalid(false); onChange(selectedCodeValue(value, field.type)); }} /></div>;
  }
  const nestedProperty = field.key.endsWith("EXPORT_COUNTRY_DESTINATION") ? "CountryDestination" : field.key.endsWith("DISPATCHIMPORTOFFICE") || field.key.endsWith("DELIVERY_PLACE_CUSTOMS_OFFICE") ? "ReferenceNumber" : null;
  if (nestedProperty) {
    const value = field.value && typeof field.value === "object" && !Array.isArray(field.value) ? String(field.value[nestedProperty] ?? "") : "";
    return <div className="detail-field"><label htmlFor={id}>{field.label}</label><Input id={id} value={value} disabled={disabled} maxLength={nestedProperty === "CountryDestination" ? 2 : 8} placeholder={nestedProperty === "CountryDestination" ? "Ex. : CN" : "Ex. : FR004310"} onChange={(event) => { onInvalid(false); onChange(event.target.value ? { [nestedProperty]: event.target.value.toUpperCase() } : null); }} /><span className="field-hint">{nestedProperty === "CountryDestination" ? "Code pays à deux lettres." : "Code du bureau de douane."}</span></div>;
  }
  const longText = /CERTIFICATE_TEXT|COMPLEMENTARY_INFORMATION|OTHER_INFORMATION|DESCRIPTION/.test(field.key);
  if (compact && field.type !== "null" && !longText) return <div className="detail-field"><label htmlFor={id}>{field.label}</label><Input id={id} disabled={disabled} value={raw} status={invalid ? "error" : undefined} aria-invalid={invalid} onChange={(event) => {
    const text = event.target.value; setRaw(text);
    const bad = field.type === "number" && (!text.trim() || !Number.isFinite(Number(text)));
    setInvalid(bad); onInvalid(bad); if (!bad) onChange(field.type === "number" ? Number(text) : text);
  }} />{invalid && <span className="field-error">Saisissez un nombre valide.</span>}</div>;
  return <div className="detail-field"><label htmlFor={id}>{field.label}</label>{field.type === "null" ? <Input.TextArea id={id} autoSize={{ minRows: 1, maxRows: 5 }} disabled={disabled} value={raw} status={invalid ? "error" : undefined} aria-invalid={invalid} onChange={(event) => {
    const text = event.target.value; setRaw(text);
    try { const value = JSON.parse(text || "null") as Value; setInvalid(false); onInvalid(false); onChange(value); }
    catch { setInvalid(true); onInvalid(true); }
  }} /> : <Input.TextArea id={id} autoSize={{ minRows: 1, maxRows: 5 }} disabled={disabled} value={raw} status={invalid ? "error" : undefined} aria-invalid={invalid} onChange={(event) => {
    const text = event.target.value; setRaw(text);
    if (field.type === "number") {
      const number = Number(text); const bad = !text.trim() || !Number.isFinite(number);
      setInvalid(bad); onInvalid(bad); if (!bad) onChange(number);
    } else { setInvalid(false); onInvalid(false); onChange(text); }
  }} />}{invalid && <span className="field-error">{field.type === "null" ? "Saisissez une valeur JSON valide." : "Saisissez un nombre valide."}</span>}</div>;
}

export function OrderEditor({ initial }: { initial: Demo }) {
  const router = useRouter();
  const [source, setSource] = useState(initial.source);
  const [status, setStatus] = useState("Toutes les modifications sont enregistrées.");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [invalidCount, setInvalidCount] = useState(0);
  const [senderGeneration, setSenderGeneration] = useState(0);
  const [pendingTargets, setPendingTargets] = useState<Record<string, boolean>>({});
  const senderPending = Object.values(pendingTargets).some(Boolean);
  const exportMode = Number(source.document.MOVEMENT_DESTINATION_TYPE_CODE) === 6;
  const sourceRef = useRef(source);
  const saved = useRef(JSON.stringify(source));
  const version = useRef(initial.sourceVersion);
  const invalid = useRef(new Set<string>());
  const inFlight = useRef<Promise<void> | null>(null);
  const mounted = useRef(true);

  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const flush = useCallback(async () => {
    if (inFlight.current) await inFlight.current;
    if (invalid.current.size) throw new Error("Corrigez les champs signalés avant de continuer.");
    if (JSON.stringify(sourceRef.current) === saved.current) return;
    const task = (async () => {
      while (JSON.stringify(sourceRef.current) !== saved.current) {
        if (invalid.current.size) throw new Error("Corrigez les champs signalés avant de continuer.");
        const snapshot = sourceRef.current;
        if (mounted.current) setStatus("Enregistrement en cours…");
        const response = await fetch(`/api/daes/${initial.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ source: snapshot, sourceVersion: version.current }) });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Enregistrement impossible.");
        version.current = result.sourceVersion; saved.current = JSON.stringify(snapshot);
      }
      if (mounted.current) { setStatus("Toutes les modifications sont enregistrées."); setError(""); }
    })();
    inFlight.current = task;
    try { await task; } finally { inFlight.current = null; }
  }, [initial.id]);

  useEffect(() => {
    if (JSON.stringify(source) === saved.current || invalidCount) return;
    const timer = setTimeout(() => { flush().catch((err: Error) => { if (mounted.current) { setError(err.message); setStatus("Modifications non enregistrées."); } }); }, 700);
    return () => clearTimeout(timer);
    // flush reads the latest source and version through refs; edits schedule autosave.
  }, [source, invalidCount, flush]);

  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => { if (invalid.current.size || JSON.stringify(sourceRef.current) !== saved.current) event.preventDefault(); };
    window.addEventListener("beforeunload", handler); return () => window.removeEventListener("beforeunload", handler);
  }, []);

  function update(key: string, value: Value, article?: number) {
    const current = sourceRef.current;
    const next = article === undefined ? { ...current, document: { ...current.document, [key]: value } } : { ...current, articles: current.articles.map((row, index) => index === article ? { ...row, [key]: value } : row) };
    for (const key of invalid.current) {
      if (!key.startsWith("document-")) continue;
      const fieldKey = key.slice(9);
      const target = optionalDocumentFields.find((field) => field.key === fieldKey)?.target ?? initial.rules.find((rule) => rule.source === `document.${fieldKey}`)?.target;
      if (target && !isFieldVisible(target, next.document, initial.fieldVisibilityRules)) invalid.current.delete(key);
    }
    setInvalidCount(invalid.current.size);
    sourceRef.current = next; setSource(next); setStatus("Modifications en attente d’enregistrement…"); setError("");
  }
  const applySender = useCallback(async (selection: SenderSelection, target: PartyTarget = "dispatch") => {
    setBusy(true);
    try {
      await flush();
      const response = await fetch(`/api/daes/${initial.id}/${target === "dispatch" ? "dispatch" : "parties"}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...selection, target, sourceVersion: version.current }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Sélection du lieu d’expédition impossible.");
      sourceRef.current = result.source; saved.current = JSON.stringify(result.source); version.current = result.sourceVersion;
      setSource(result.source); setSenderGeneration((value) => value + 1); setStatus("Coordonnées enregistrées depuis le référentiel douanier."); setError("");
    } finally { setBusy(false); }
  }, [flush, initial.id]);
  function fieldInvalid(key: string, bad: boolean) {
    if (bad) invalid.current.add(key); else invalid.current.delete(key);
    setInvalidCount(invalid.current.size);
  }
  async function changeDestination(value: number, field: Field) {
    setBusy(true); setError("");
    try {
      if (Number(sourceRef.current.document.MOVEMENT_DESTINATION_TYPE_CODE) === 6) await flush();
      update(field.key, field.type === "string" ? String(value) : value);
    } catch (err) { setError(err instanceof Error ? err.message : "Enregistrement impossible."); }
    finally { setBusy(false); }
  }
  async function openMappings() {
    setBusy(true); setError("");
    try { await flush(); router.push(`/mappings?dae=${initial.id}`); }
    catch (err) { setError(err instanceof Error ? err.message : "Enregistrement impossible."); setBusy(false); }
  }
  async function download() {
    setBusy(true); setError("");
    try {
      await flush();
      const response = await fetch("/api/exports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ daeId: initial.id, sourceVersion: version.current }) });
      if (!response.ok) throw new Error((await response.json()).error ?? "Export impossible.");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a"); link.href = url; link.download = `DAE-${initial.orderId}.json`; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000); setStatus("Modifications enregistrées. Fichier JSON généré.");
    } catch (err) { setError(err instanceof Error ? err.message : "Export impossible."); }
    finally { setBusy(false); }
  }
  const fields = (scope: string, row: FlatRow) => initial.rules.filter((rule) => rule.source.startsWith(`${scope}.`)).filter((rule, index, all) => all.findIndex((item) => item.source === rule.source) === index).map((rule) => ({ key: rule.source.slice(9), target: rule.target, label: describeTarget(rule.target).label, type: rule.type, value: row[rule.source.slice(9)], group: describeTarget(rule.target).group }));
  const partyFields = partyDefinitions.flatMap((party) => [{ key: party.numberKey, target: party.numberTarget, label: "Numéro d’accise" }, ...addressFields.filter((field) => field.key !== "COUNTRY" || !["DISPATCH", "DELIVERY"].includes(party.prefix))].map((field) => ({ key: `${party.prefix}_${field.key}`, label: field.label, group: party.group, target: `/SubmittedDraftOfEADESAD/${party.target}/${field.target}` }))).filter((field) => Object.hasOwn(source.document, field.key)).map((field) => ({ ...field, type: "string", value: source.document[field.key] }));
  const mappedDocumentFields = fields("document", source.document).filter((field) => !optionalDocumentFields.some((optional) => optional.key === field.key));
  const conditionalFields = optionalDocumentFields.map((field) => ({ ...field, type: "null", value: source.document[field.key], group: "Formalités particulières" }));
  const allDocumentFields: (Field & { group: string })[] = [...mappedDocumentFields.filter((field) => !partyDefinitions.some((party) => party.group === field.group)), ...partyFields, ...conditionalFields];

  const destinationField = allDocumentFields.find((field) => field.key === "MOVEMENT_DESTINATION_TYPE_CODE");
  const documentFields = allDocumentFields.filter((field) => field !== destinationField && isFieldVisible(field.target ?? "", source.document, initial.fieldVisibilityRules));
  const fieldSpan = (field: Field) => {
    if (/STREET_NAME|CERTIFICATE_TEXT|COMPLEMENTARY_INFORMATION|OTHER_INFORMATION/.test(field.key) || (field.type === "null" && !optionalDocumentFields.some((optional) => optional.key === field.key))) return "span-full";
    if (/(?:^|_)NAME$|EXCISE_NUMBER|TRADERID|REFERENCE_OF_TAX_WAREHOUSE|TRANSPORT_ARRANGEMENT|GUARANTOR_TYPE_CODE|TRANSPORT_MODE_CODE/.test(field.key)) return "span-two";
    return "span-one";
  };
  const renderFields = (entries: Field[], article?: number, leading?: React.ReactNode) => <div className={article === undefined ? "field-grid document-grid" : "field-grid"}>{leading}{entries.map((field) => {
    const readOnly = ["DISPATCH_", "RECIPIENT_", "DELIVERY_"].some((prefix) => field.key.startsWith(prefix)) && article === undefined && !exportMode;
    const key = `${field.key}-${["SENDER_", "DISPATCH_", "RECIPIENT_", "DELIVERY_"].some((prefix) => field.key.startsWith(prefix)) || field.key === "CUSTOMS_REFERENCE_NUMBER" ? senderGeneration : 0}`;
    const content = readOnly ? <div className="detail-field readonly-field" key={key}><span className="field-label">{field.label}</span><div>{String(field.value ?? "Non renseigné")}</div></div> : <EditorField key={key} compact={article === undefined} field={{ ...field, submissionType: Number(source.document.SUBMISSION_SUBMISSION_MESSAGE_TYPE), key: `${article ?? "document"}-${field.key}` }} disabled={busy} onChange={(value) => update(field.key, value, article)} onInvalid={(bad) => fieldInvalid(`${article ?? "document"}-${field.key}`, bad)} />;
    return article === undefined ? <div className={`document-field ${fieldSpan(field)}`} key={key}>{content}</div> : content;
  })}</div>;
  const groupFields = (group: string) => documentFields.filter((field) => field.group === group);
  const renderGroup = (group: string, heading = false) => {
    const entries = groupFields(group);
    if (!entries.length) return null;
    return <div className="dae-subsection" key={group}>{heading && <h4>{group}</h4>}
      {group === "Lieu d’expédition" && <SenderLookup label={group} initialNumber={String((initial.operationType === "ACHAT" ? source.document.DISPATCH_REFERENCE_OF_TAX_WAREHOUSE : source.document.SENDER_EXCISE_NUMBER) || "")} disabled={busy} onSelect={(selection) => applySender(selection)} onPending={(pending) => setPendingTargets((current) => ({ ...current, dispatch: pending }))} />}
      {(initial.operationType === "VENTE" || exportMode) && ["Destinataire", "Lieu de livraison"].includes(group) && <SenderLookup label={group} initialNumber={String(source.document.RECIPIENT_TRADERID ?? "")} disabled={busy} onSelect={(selection) => applySender(selection, group === "Destinataire" ? "recipient" : "delivery")} onPending={(pending) => setPendingTargets((current) => ({ ...current, [group]: pending }))} />}
      {renderFields(entries)}
    </div>;
  };
  const declarationOrder = ["ORIGIN_TYPE_CODE", "SUBMISSION_SUBMISSION_MESSAGE_TYPE", "SUBMISSION_DEFERRED_SUBMISSION_FLAG", "ORDER_NUMBER", "LOCAL_REFERENCE_NUMBER", "INVOICE_NUMBER", "INVOICE_DATE", "DATE_OF_DISPATCH", "TIME_OF_DISPATCH"];
  const declarationFields = documentFields.filter((field) => ["Commande", "Déclaration"].includes(field.group)).sort((a, b) => (declarationOrder.indexOf(a.key) < 0 ? 100 : declarationOrder.indexOf(a.key)) - (declarationOrder.indexOf(b.key) < 0 ? 100 : declarationOrder.indexOf(b.key)));
  const transportFields = documentFields.filter((field) => ["Transport", "Mouvement", "Garantie"].includes(field.group));
  const documentGroups = ["Attestation", "Bureau de douane", "Formalités particulières"].filter((group) => groupFields(group).length);


  return <div className="order-detail dae-detail">
    <div className="workbench-toolbar order-toolbar"><div><span className="page-eyebrow">DAE · BROUILLON</span><h2>DAE-{initial.id.padStart(6, "0")} · {initial.operationType}</h2><p>Commande d’origine : {initial.orderId} · {String(source.document.SENDER_NAME ?? source.document.SENDER_EXCISE_NUMBER ?? "")}</p><span role="status" className="save-status">{status}</span></div><Space wrap><Button onClick={openMappings} disabled={busy || invalidCount > 0}>Voir les paramètres de correspondance</Button><Button type="primary" onClick={download} loading={busy} disabled={invalidCount > 0 || senderPending}>Générer le JSON</Button></Space></div>
    {error && <Alert type="error" showIcon title={error} />}
    {invalidCount > 0 && <Alert type="warning" title="Corrigez les champs signalés pour enregistrer ou générer le JSON." />}
    <div className="dae-form-sections">
      <section className="detail-card"><h3>Déclaration et commande</h3>
        {renderFields(declarationFields, undefined, destinationField && <div className="document-field span-two destination-field"><label htmlFor="destination-type">Type de destination</label><Select id="destination-type" style={{ width: "100%" }} value={Number(destinationField.value)} disabled={busy} options={[{ value: 1, label: "1 — Entrepôt fiscal (EA)" }, { value: 2, label: "2 — Destinataire enregistré (DE)" }, { value: 6, label: "6 — Exportation hors du territoire fiscal de l’UE" }]} onChange={(value) => { void changeDestination(value, destinationField); }} /></div>)}
      </section>
      <section className="detail-card"><h3>Expéditeur</h3>{renderGroup("Expéditeur")}</section>
      <section className="detail-card"><h3>Lieu d’expédition</h3>{renderGroup("Lieu d’expédition")}</section>
      <section className="detail-card"><h3>Destinataire et livraison</h3>{renderGroup("Destinataire", true)}{renderGroup("Lieu de livraison", true)}</section>
      {(transportFields.length > 0 || groupFields("Transporteur").length > 0) && <section className="detail-card"><h3>Transport et garantie</h3>{renderFields(transportFields)}{renderGroup("Transporteur", true)}</section>}
      {documentGroups.length > 0 && <section className="detail-card"><h3>Documents et formalités</h3>{documentGroups.map((group) => renderGroup(group, true))}</section>}
    </div>
    <section className="article-section"><div className="section-heading"><h3>Articles de la commande</h3><span>{source.articles.length} lignes</span></div><div className="article-list">{source.articles.map((row, index) => {
      const entries = fields("articles", row).filter((field) => Object.hasOwn(row, field.key));
      return <article className="article-card" key={index}><div className="article-card-heading"><span className="line-badge">{String(index + 1).padStart(2, "0")}</span><div><h4>{String(row.DESIGNATION_OF_ORIGIN)}</h4><p>{String(row.COMMERCIAL_DESCRIPTION)}</p></div></div>{renderFields(entries.filter((field) => mainArticleFields.includes(field.key)), index)}<details className="secondary-details"><summary>Autres informations de l’article</summary>{renderFields(entries.filter((field) => !mainArticleFields.includes(field.key)), index)}</details></article>;
    })}</div></section>
  </div>;
}



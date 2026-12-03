"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Button, Input, Radio, Spin } from "antd";
import type { SenderCandidate } from "@/lib/expediteur-api-core";
import { readApiResponse } from "@/lib/api-response";
import { ApiErrorAlert } from "@/components/api-error-alert";
export type SenderSelection = { lookupId: string; candidateId: string };
export function SenderLookup({ initialNumber, disabled, onSelect, onPending, label = "Lieu d’expédition" }: { label?: string; initialNumber: string; disabled: boolean; onSelect: (selection: SenderSelection) => Promise<void>; onPending: (pending: boolean) => void }) {
  const searchId = useId();
  const [numberOverride, setNumberOverride] = useState<string | null>(null);
  const number = numberOverride ?? initialNumber;
  const [request, setRequest] = useState<{ number: string; version: number } | null>(null);
  const [candidates, setCandidates] = useState<SenderCandidate[]>([]);
  const [lookupId, setLookupId] = useState("");
  const [selected, setSelected] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [requestUrl, setRequestUrl] = useState("");
  const [notice, setNotice] = useState("");
  const callbacks = useRef({ onSelect, onPending });
  const currentNumber = useRef(initialNumber);
  const controllerRef = useRef<AbortController | null>(null);
  useEffect(() => () => { callbacks.current.onPending(false); }, []);
  useEffect(() => { currentNumber.current = number; }, [number]);
  useEffect(() => { callbacks.current = { onSelect, onPending }; }, [onSelect, onPending]);
  useEffect(() => {
    if (!request) return;
    const controller = new AbortController(); controllerRef.current = controller;
    callbacks.current.onPending(true);
    void (async () => {
      setCandidates([]); setLookupId(""); setSelected(undefined); setError(null); setNotice(""); setRequestUrl("");
      const query = request.number.trim().toUpperCase();
      if (!/^[A-Z]{2}[A-Z0-9]{5,18}$/.test(query)) { setError(new Error("Saisissez un numéro d’accise valide.")); callbacks.current.onPending(false); return; }
      setLoading(true);
      try {
        const r = await fetch(`/api/referentiels/expediteurs?exciseNumber=${encodeURIComponent(query)}`, { signal: controller.signal, cache: "no-store" });
        const data = await readApiResponse<{ disabled: boolean; candidates: SenderCandidate[]; lookupId: string; requestUrl?: string }>(r);
        if (controller.signal.aborted || currentNumber.current.trim().toUpperCase() !== query) return;
        setRequestUrl(data.requestUrl ?? "");
        if (data.disabled) { setNotice("La recherche API est désactivée dans les paramètres."); callbacks.current.onPending(false); return; }
        const rows = data.candidates as SenderCandidate[]; setCandidates(rows); setLookupId(data.lookupId ?? "");
        if (rows.length === 1) {
          setSelecting(true);
          await callbacks.current.onSelect({ lookupId: data.lookupId, candidateId: rows[0].id });
          if (!controller.signal.aborted) { setSelected(rows[0].id); callbacks.current.onPending(false); setNotice("Coordonnées enregistrées à partir du résultat API."); }
        } else if (!rows.length) { setNotice("Aucun résultat trouvé. Les coordonnées enregistrées restent inchangées."); callbacks.current.onPending(false); }
      } catch (err) { if (!controller.signal.aborted) { setError(err instanceof Error ? err : new Error("Recherche impossible.")); callbacks.current.onPending(false); } }
      finally { if (!controller.signal.aborted) { setLoading(false); setSelecting(false); } }
    })();
    return () => { controller.abort(); };
  }, [request]);
  async function select(candidateId: string) {
    setSelecting(true); setError(null); callbacks.current.onPending(true);
    try {
      await callbacks.current.onSelect({ lookupId, candidateId });
      setSelected(candidateId); callbacks.current.onPending(false); setNotice("Coordonnées enregistrées. Le numéro retenu est celui du résultat API sélectionné.");
    } catch (err) { setError(err instanceof Error ? err : new Error("Sélection impossible.")); }
    finally { setSelecting(false); }
  }
  return <div className="sender-lookup"><label className="field-label" htmlFor={searchId}>{label} · N° d’accise de recherche</label><div className="lookup-toolbar"><Input id={searchId} value={number} disabled={disabled || selecting} onChange={(event) => { const value = event.target.value.toUpperCase(); currentNumber.current = value; setNumberOverride(value); controllerRef.current?.abort(); setLoading(false); setCandidates([]); setLookupId(""); setSelected(undefined); setNotice(""); setError(null); setRequestUrl(""); callbacks.current.onPending(false); }} onPressEnter={() => setRequest((current) => ({ number, version: (current?.version ?? 0) + 1 }))} /><Button onClick={() => setRequest((current) => ({ number, version: (current?.version ?? 0) + 1 }))} disabled={disabled || loading || selecting}>Rechercher</Button></div><span className="field-hint">Ce numéro sert uniquement à la recherche. Le numéro enregistré provient du résultat sélectionné.</span>{loading && <Spin description="Recherche dans le référentiel…"><div style={{ minHeight: 40 }} /></Spin>}{error && <ApiErrorAlert error={error} />}{requestUrl && <details className="technical-details"><summary>URL de l’API appelée</summary><code>{requestUrl}</code></details>}{notice && <p role="status">{notice}</p>}{candidates.length > 0 && <><p>{candidates.length > 1 ? "Plusieurs résultats sont disponibles. Sélectionnez les coordonnées à enregistrer." : "Résultat retourné par l’API :"}</p><Radio.Group value={selected} disabled={disabled || loading || selecting} onChange={(event) => { void select(event.target.value); }} className="sender-options">{candidates.map((item) => <Radio key={item.id} value={item.id}><strong>{item.values.DISPATCH_NAME}</strong><span>{item.values.DISPATCH_REFERENCE_OF_TAX_WAREHOUSE}</span><span>{[item.values.DISPATCH_STREET_NAME, item.values.DISPATCH_POSTCODE, item.values.DISPATCH_CITY, item.values.DISPATCH_COUNTRY].filter(Boolean).join(" · ")}</span></Radio>)}</Radio.Group></>}</div>;
}


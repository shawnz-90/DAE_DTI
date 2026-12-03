"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Modal, Radio } from "antd";
import type { OperationType } from "@/lib/dae-parties";
export function CreateDaeButton({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [operation, setOperation] = useState<OperationType>();
  async function create() {
    setBusy(true); setError("");
    try {
      if (!operation) throw new Error("Choisissez ACHAT ou VENTE.");
      const response = await fetch("/api/daes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId, operationType: operation }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Création impossible.");
      router.push(`/daes/${result.id}`);
    } catch (err) { setError(err instanceof Error ? err.message : "Création impossible."); setBusy(false); }
  }
  return <div><Button type="primary" loading={busy} onClick={() => { setOperation(undefined); setError(""); setOpen(true); }}>Créer un DAE</Button><Modal title="Créer un DAE : achat ou vente ?" open={open} onCancel={() => !busy && setOpen(false)} onOk={create} okText="Créer le DAE" cancelText="Annuler" confirmLoading={busy} okButtonProps={{ disabled: !operation }} closable={!busy} maskClosable={!busy}><Radio.Group value={operation} onChange={(event) => setOperation(event.target.value)} disabled={busy}><Radio value="ACHAT">ACHAT</Radio><Radio value="VENTE">VENTE</Radio></Radio.Group><p>{operation === "ACHAT" ? "Votre entreprise est l’expéditeur et le destinataire. Le lieu de livraison est votre entrepôt par défaut ; le lieu d’expédition vient de la commande." : operation === "VENTE" ? "Votre entreprise expédie depuis son lieu par défaut. Le destinataire et le lieu de livraison viennent de la commande." : "Choisissez le sens de l’opération pour préparer les coordonnées."}</p>{error && <p role="alert" className="field-error">{error}</p>}</Modal></div>;
}

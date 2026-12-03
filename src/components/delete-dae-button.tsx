"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Popconfirm } from "antd";
import { readApiResponse } from "@/lib/api-response";
export function DeleteDaeButton({ id, version }: { id: string; version: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function remove() {
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/daes/${id}`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sourceVersion: version }) });
      await readApiResponse(response);
      router.refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Suppression impossible."); }
    finally { setBusy(false); }
  }
  return <div><Popconfirm title={`Supprimer le DAE-${id.padStart(6, "0")} ?`} description="La copie sera supprimée. La commande d’origine et les exports seront conservés." okText="Supprimer" cancelText="Annuler" okButtonProps={{ danger: true, loading: busy }} disabled={busy} onConfirm={remove}><Button danger size="small" loading={busy}>Supprimer</Button></Popconfirm>{error && <p role="alert" className="field-error">{error}</p>}</div>;
}

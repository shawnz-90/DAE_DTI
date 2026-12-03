import { createDae, getDaes } from "@/lib/demo-store";
export const dynamic = "force-dynamic";
export function GET() { return Response.json(getDaes()); }
export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (typeof body.orderId !== "string") throw new Error("Commande invalide.");
    if (!["ACHAT", "VENTE"].includes(body.operationType)) throw new Error("Choisissez ACHAT ou VENTE.");
    return Response.json(createDae(body.orderId, body.operationType), { status: 201 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Création impossible." }, { status: 400 });
  }
}

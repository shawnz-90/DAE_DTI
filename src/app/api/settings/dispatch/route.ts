import { addDispatchLocation, getDispatchSettings, saveDispatchSettings } from "@/lib/dispatch-settings";
export const dynamic = "force-dynamic";
export function GET() { return Response.json(getDispatchSettings(), { headers: { "Cache-Control": "no-store" } }); }
export async function PUT(request: Request) {
  try {
    const body = await request.json();
    return Response.json(saveDispatchSettings(body.sender, body.defaultLocation, body.version));
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Enregistrement impossible." }, { status: 400 }); }
}
export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (typeof body.lookupId !== "string" || typeof body.candidateId !== "string") throw new Error("Sélection invalide.");
    return Response.json(addDispatchLocation(body.lookupId, body.candidateId));
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Ajout impossible." }, { status: 400 }); }
}

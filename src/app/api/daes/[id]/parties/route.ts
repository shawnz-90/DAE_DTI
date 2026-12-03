import { selectDaeParty } from "@/lib/demo-store";
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const body = await request.json();
    if (!["recipient", "delivery"].includes(body.target) || typeof body.lookupId !== "string" || typeof body.candidateId !== "string" || !Number.isInteger(body.sourceVersion)) throw new Error("Sélection invalide.");
    return Response.json(selectDaeParty((await params).id, body.target, body.lookupId, body.candidateId, body.sourceVersion));
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Sélection impossible." }, { status: 400 }); }
}

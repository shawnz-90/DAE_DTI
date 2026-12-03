import { deleteDae, getDae, saveDae } from "@/lib/demo-store";
type Context = { params: Promise<{ id: string }> };
export async function DELETE(request: Request, { params }: Context) {
  const body = await request.json().catch(() => null);
  if (!body || !Number.isInteger(body.sourceVersion)) return Response.json({ error: "Version du DAE invalide." }, { status: 400 });
  try {
    const removed = deleteDae((await params).id, body.sourceVersion);
    return removed ? Response.json({ deleted: true }) : Response.json({ error: "DAE introuvable." }, { status: 404 });
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Suppression impossible." }, { status: 409 }); }
}
export async function GET(_request: Request, { params }: Context) {
  const dae = getDae((await params).id);
  return dae ? Response.json(dae) : Response.json({ error: "DAE introuvable." }, { status: 404 });
}
export async function PUT(request: Request, { params }: Context) {
  try {
    const body = await request.json();
    if (!Number.isInteger(body.sourceVersion)) throw new Error("Version du DAE invalide.");
    return Response.json(saveDae((await params).id, body.source, body.sourceVersion));
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Enregistrement impossible." }, { status: 400 });
  }
}

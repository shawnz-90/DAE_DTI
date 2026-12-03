import { exportDae } from "@/lib/demo-store";
export async function POST(request: Request) {
  try {
    const text = await request.text();
    const body = text ? JSON.parse(text) : {};
    if (typeof body.daeId !== "string") throw new Error("Sélectionnez un DAE à exporter.");
    if (body.sourceVersion !== undefined && !Number.isInteger(body.sourceVersion)) throw new Error("Version du document invalide.");
    const { filename, payload } = exportDae(body.daeId, body.sourceVersion);
    return new Response(payload, { headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Export impossible." }, { status: 400 });
  }
}

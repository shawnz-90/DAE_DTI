import { getApiSettings, saveApiSettings } from "@/lib/expediteur-api";
export const dynamic = "force-dynamic";
export function GET() { return Response.json(getApiSettings(), { headers: { "Cache-Control": "no-store" } }); }
export async function PUT(request: Request) {
  try {
    const body = await request.json();
    if (!Number.isInteger(body.version)) throw new Error("Version des paramètres invalide.");
    if (body.clearCookie !== undefined && typeof body.clearCookie !== "boolean") throw new Error("Paramètres du cookie invalides.");
    return Response.json(saveApiSettings(body.config, body.version, body.cookie, body.clearCookie));
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Enregistrement impossible." }, { status: 400 }); }
}

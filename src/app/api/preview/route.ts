import { validateMapping } from "@/lib/demo-store";
export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (!Array.isArray(body.rules) || !body.rules.every((rule: { target?: unknown; source?: unknown; type?: unknown }) => rule && typeof rule.target === "string" && typeof rule.source === "string" && typeof rule.type === "string")) throw new Error("Configuration invalide.");
    if (body.daeId !== undefined && typeof body.daeId !== "string") throw new Error("DAE invalide.");
    return Response.json(validateMapping(body.rules, body.daeId));
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Génération impossible." }, { status: 400 });
  }
}

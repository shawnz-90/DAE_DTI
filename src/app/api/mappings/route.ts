import { saveMapping } from "@/lib/demo-store";
import type { Rule } from "@/lib/mapping-engine";
export async function PUT(request: Request) {
  try {
    const body = await request.json();
    if (!Array.isArray(body.rules) || !Number.isInteger(body.version) || !body.rules.every((rule: Rule) => rule && typeof rule.target === "string" && typeof rule.source === "string" && typeof rule.type === "string")) throw new Error("Configuration invalide.");
    if (body.daeId !== undefined && typeof body.daeId !== "string") throw new Error("DAE invalide.");
    return Response.json(saveMapping(body.rules, body.version, body.daeId));
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Enregistrement impossible." }, { status: 400 });
  }
}

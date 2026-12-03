import { lookupSenders } from "@/lib/expediteur-api";
import { ApiRequestError } from "@/lib/api-request-error";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const number = new URL(request.url).searchParams.get("exciseNumber")?.trim().toUpperCase() ?? "";
    return Response.json(await lookupSenders(number), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json(error instanceof ApiRequestError ? { error: error.message, details: error.details, requestUrl: error.requestUrl, upstreamStatus: error.upstreamStatus } : { error: error instanceof Error ? error.message : "Recherche impossible." }, { status: error instanceof ApiRequestError ? error.status : 400, headers: { "Cache-Control": "no-store" } });
  }
}

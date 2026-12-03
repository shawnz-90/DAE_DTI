export class ApiResponseError extends Error {
  constructor(message: string, public status: number, public details?: string, public requestUrl?: string, public upstreamStatus?: number) { super(message); }
}
export async function readApiResponse<T>(response: Response): Promise<T> {
  const text = await response.text();
  let data: Record<string, unknown> | undefined;
  try { data = JSON.parse(text); } catch { /* A local proxy/router can also return HTML. */ }
  if (!response.ok || !data) {
    throw new ApiResponseError(typeof data?.error === "string" ? data.error : response.ok ? `Le serveur ne renvoie pas de JSON valide (HTTP ${response.status}).` : `La requête a échoué (HTTP ${response.status}).`, response.status,
      typeof data?.details === "string" ? data.details : undefined,
      typeof data?.requestUrl === "string" ? data.requestUrl : undefined,
      typeof data?.upstreamStatus === "number" ? data.upstreamStatus : undefined);
  }
  return data as T;
}

export class ApiRequestError extends Error {
  constructor(message: string, public status: number, public requestUrl?: string, public upstreamStatus?: number, public details?: string) { super(message); this.name = "ApiRequestError"; }
}

export function safeApiMessage(payload: unknown, secrets: string[] = []): string {
  function messages(value: unknown, depth = 0): string[] {
    if (depth > 5) return [];
    if (typeof value === "string") return [value];
    if (Array.isArray(value)) return value.slice(0, 10).flatMap((item) => messages(item, depth + 1));
    if (value && typeof value === "object") return ["title", "message", "detail", "description", "error", "errors", "error_description"].flatMap((key) => messages((value as Record<string, unknown>)[key], depth + 1));
    return [];
  }
  let text = [...new Set(messages(payload))].join(" · ");
  for (const secret of secrets.filter(Boolean).sort((a, b) => b.length - a.length)) text = text.replaceAll(secret, "[masqué]");
  return text.replace(/(?:Bearer\s+)[^\s"<>]+/gi, "Bearer [masqué]").slice(0, 3000);
}

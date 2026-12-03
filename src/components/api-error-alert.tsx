import Link from "next/link";
import { Alert } from "antd";
import { ApiResponseError } from "@/lib/api-response";
export function ApiErrorAlert({ error }: { error: Error }) {
  const detail = error instanceof ApiResponseError ? error : undefined;
  return <Alert type="error" showIcon title={error.message} description={<div className="api-error-details">{detail?.upstreamStatus !== undefined && <div>Statut de l’API douanière : HTTP {detail.upstreamStatus}</div>}{detail?.details && <div className="api-error-message">{detail.details}</div>}{detail?.requestUrl && <div><span>URL appelée :</span><code>{detail.requestUrl}</code></div>}<Link className="text-link" href="/settings/apis">Vérifier les paramètres API →</Link></div>} />;
}

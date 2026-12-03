import Link from "next/link";
import { getOrders } from "@/lib/demo-store";
import { CreateDaeButton } from "@/components/create-dae-button";
export const dynamic = "force-dynamic";
export default function OrdersPage() {
  const orders = getOrders();
  return <div className="workbench"><div className="workbench-toolbar"><div><span className="page-eyebrow">DONNÉES D’ORIGINE</span><h2>Commandes</h2><p>Les commandes sont en lecture seule. Créez un DAE pour préparer votre déclaration.</p></div><Link className="text-link" href="/daes">Voir les DAE →</Link></div>{orders.map((order) => <div className="order-summary" key={order.id}><div><span className="field-label">Commande</span><Link className="text-link" href={`/orders/${order.id}`}><strong>{order.id}</strong></Link></div><div><span className="field-label">Expéditeur</span><strong>{String(order.source.document.SENDER_NAME ?? order.source.document.SENDER_EXCISE_NUMBER ?? "Non renseigné")}</strong></div><div><span className="field-label">Date d’expédition</span><strong>{String(order.source.document.DATE_OF_DISPATCH)}</strong></div><div><span className="field-label">Articles</span><strong>{order.source.articles.length}</strong></div><CreateDaeButton orderId={order.id} /></div>)}</div>;
}
